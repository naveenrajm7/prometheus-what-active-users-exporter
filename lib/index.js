'use strict'

const { PrometheusExporter } = require('@opentelemetry/exporter-prometheus')
const { MeterProvider } = require('@opentelemetry/sdk-metrics')

const pkg = require('../package.json')

const gracefulShutdown = require('http-graceful-shutdown')
const w = require('./w')
const loginctl = require('./loginctl')
const parser = require('./parser')
const loginctlParser = require('./loginctl-parser')
const flags = require('./flags')

const commandLineFlags = flags(process.argv)

const host = commandLineFlags.host || process.env.EXPORTER_LISTEN_HOST || '127.0.0.1'
const port = commandLineFlags.port || process.env.EXPORTER_LISTEN_PORT || '9839'
const endpoint = commandLineFlags.endpoint || process.env.EXPORTER_METRICS_ENDPOINT || '/metrics'
const prefix = commandLineFlags.prefix || process.env.EXPORTER_METRICS_PREFIX || 'what'
const appendTimestamp = commandLineFlags.timestamp || Boolean(process.env.EXPORTER_METRICS_APPEND_TIMESTAMP)
const interval = Number(commandLineFlags.interval || process.env.EXPORTER_CHECK_INTERVAL_MILLIS || 5000)
const mode = commandLineFlags.mode || process.env.EXPORTER_SCRAPE_MODE || 'w'

console.log(`${pkg.name} ${pkg.version}

Started with configuration:
host         ${host}
port         ${port}
endpoint     ${endpoint}
prefix       ${prefix}
timestamp    ${appendTimestamp}
interval     ${interval}
mode         ${mode}
`)

const exporter = new PrometheusExporter({ host, port, endpoint, appendTimestamp, prefix }, () => {
    console.log('Exporter now running on port', port);
})

const meterProvider = new MeterProvider({
    readers: [exporter],
})

const meter = meterProvider.getMeter('default')

let up = 1
// keep old and new state in array
// index -1 is always new
// other indices are old and metrics need to be removed
let aggregatedUserSessions = []
let singleUserSessions = []

const userSessionsGauge = meter.createObservableGauge('user_sessions_currently_active', {
    description: 'Sum of sessions per user',
    constantLabels: ['user']
}).addCallback((observer) => {
    // reset previous metrics first
    const outdatedMetrics = aggregatedUserSessions.slice(0, -1)
    outdatedMetrics.forEach(metric => {
        Object.keys(metric).forEach((key) => {
            observer.observe(0, {
                user: key
            })
        })
    })

    aggregatedUserSessions = [aggregatedUserSessions.at(-1)]

    // and update new metrics then
    const newMetrics = aggregatedUserSessions.at(-1)
    if (newMetrics) {
        Object.keys(newMetrics).forEach((key) => {
            observer.observe(newMetrics[key].length, {
                user: key
            })
        })
    }
})

meter.createObservableGauge('each_session_currently_active', {
    description: 'Single sessions per user',
    constantLabels: ['user', 'ip', 'tty']
}).addCallback((observer) => {
    // reset previous metrics first
    const outdatedMetrics = singleUserSessions.slice(0, -1)
    outdatedMetrics.forEach((metric) => {
        Object.entries(metric).forEach(([key, { user, from, tty }]) => {
            observer.observe(0, {
                ip: from,
                user,
                tty
            })
        })
    })

    singleUserSessions = [singleUserSessions.at(-1)]

    // and update new metrics then
    const newMetrics = singleUserSessions.at(-1)
    newMetrics && Object.entries(newMetrics).forEach(([key, { user, from, tty }]) => {
        observer.observe(1, {
            ip: from,
            user,
            tty
        })
    })
})

meter.createObservableGauge('up', {
    description: 'Health and status of the exporter',
    constantLabels: ['version']
}).addCallback(observe => {
    observe.observe(up, {
        version: pkg.version
    })
})

const lookup = async () => {
    try {
        if (mode === 'loginctl') {
            // Use loginctl to get list of users with sessions
            const loginctlResult = await loginctl()
            up = 1
            const loginctlUsers = loginctlParser(loginctlResult)
            
            // For what_user_sessions_currently_active: count each user once
            const aggregatedUserSessionsByUser = loginctlUsers.reduce((context, { user }) => {
                if (!Array.isArray(context[user])) {
                    context[user] = []
                }
                // Each user in loginctl list-users counts as 1 session
                context[user].push({ user })
                return context
            }, {})
            aggregatedUserSessions.push(aggregatedUserSessionsByUser)
            
            // For what_each_session_currently_active: not used in loginctl mode for now
            // Push empty array to maintain consistency
            singleUserSessions.push([])
        } else {
            // Use w command (original behavior)
            const wResult = await w()
            up = 1
            const result = parser(wResult)

            const sessionsByUser = result.map(({ user, 'login@': login, from, tty }) => {
                return Object.assign({}, { user, login, from, tty })
            })
            singleUserSessions.push(sessionsByUser)

            const aggregatedUserSessionsByUser = sessionsByUser.reduce((context, next) => {
                if (!Array.isArray(context[next.user])) {
                    context[next.user] = []
                }
                context[next.user].push(next)
                return context
            }, {})
            aggregatedUserSessions.push(aggregatedUserSessionsByUser)
        }
    } catch (e) {
        up = 0
        console.log(`Could not gather metrics. Will retry after ${interval} ms`, e)
    }
}
const lookupInterval = setInterval(lookup, interval)
lookup()

gracefulShutdown(exporter._server, {
    development: false,
    timeout: 5000,
    signals: 'SIGINT SIGTERM',
    onShutdown: () => {
        clearInterval(lookupInterval)
    }
})

module.exports = () => {
    clearInterval(lookupInterval)
    return exporter.stopServer()
}