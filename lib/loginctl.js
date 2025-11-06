'use strict'

const { exec } = require('child_process')
const { platform } = require('os')

let shell

if (platform().includes('win')) {
    process.env.comspec = 'C:\\Program Files\\Git\\git-bash.exe'
    shell = 'bash'
}

if (process.env.NODE_ENV === 'ci' || platform().includes('win')) {
    module.exports = () => {
        return Promise.resolve(`      UID USER     LINGER STATE
        0 root     no     active
244 userA  yes    active
244 userB no     closing
244 userC yes    lingering
244 userD    yes    active
244 userE yes    active

6 users listed.
    `)
    }
} else {
    module.exports = () => {
        return new Promise((resolve, reject) => {
            exec('loginctl list-users', {
                shell
            }, (err, stdout, stderr) => {
                if (err) {
                    reject(err)
                } else {
                    resolve(stdout)
                }
            })
        })
    }
}
