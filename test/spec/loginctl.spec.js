'use strict'

const loginctl = require('../../lib/loginctl')
const { platform } = require('os')
const { expect } = require('chai')

let describeOrSkip

if (platform().includes('win')) {
    describeOrSkip = describe.skip
} else {
    describeOrSkip = describe
}

describeOrSkip('Loginctl', () => {
    it('executes loginctl list-users command on unix systems', async () => {
        const output = await loginctl()
        expect(output).to.contain('USER').and.to.contain('STATE').and.to.contain('LINGER')
    })
})
