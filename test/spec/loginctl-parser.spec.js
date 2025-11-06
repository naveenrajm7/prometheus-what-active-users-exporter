'use strict'

const loginctlParser = require('../../lib/loginctl-parser')
const { expect } = require('chai')

describe('Loginctl Parser', () => {
    it('returns empty result if no users logged in', () => {
        const input = `      UID USER     LINGER STATE

0 users listed.
        `
        const result = loginctlParser(input)
        expect(result).to.have.length(0)
    })

    it('returns list with size one if one user is present', () => {
        const input = `      UID USER     LINGER STATE
        0 root     no     active

1 users listed.
        `
        const results = loginctlParser(input)
        expect(results).to.have.length(1)
    })

    it('returns one user object for one logged in user', () => {
        const input = `      UID USER     LINGER STATE
        0 root     no     active

1 users listed.
        `
        const results = loginctlParser(input)
        const result = results[0]
        expect(result.uid).to.equal('0')
        expect(result.user).to.equal('root')
        expect(result.linger).to.equal('no')
        expect(result.state).to.equal('active')
    })

    it('returns multiple user objects for multiple users', () => {
        const input = `      UID USER     LINGER STATE
        0 root     no     active
244206795 pankgupt yes    active
244206820 bhatturu no     closing
244251237 userC    yes    lingering

4 users listed.
        `
        const results = loginctlParser(input)
        expect(results).to.have.length(4)
        
        const firstResult = results[0]
        expect(firstResult.uid).to.equal('0')
        expect(firstResult.user).to.equal('root')
        expect(firstResult.linger).to.equal('no')
        expect(firstResult.state).to.equal('active')
        
        const secondResult = results[1]
        expect(secondResult.uid).to.equal('244206795')
        expect(secondResult.user).to.equal('pankgupt')
        expect(secondResult.linger).to.equal('yes')
        expect(secondResult.state).to.equal('active')
        
        const thirdResult = results[2]
        expect(thirdResult.uid).to.equal('244206820')
        expect(thirdResult.user).to.equal('bhatturu')
        expect(thirdResult.linger).to.equal('no')
        expect(thirdResult.state).to.equal('closing')
        
        const fourthResult = results[3]
        expect(fourthResult.uid).to.equal('244251237')
        expect(fourthResult.user).to.equal('userC')
        expect(fourthResult.linger).to.equal('yes')
        expect(fourthResult.state).to.equal('lingering')
    })

    it('handles users with varying spacing', () => {
        const input = `      UID USER     LINGER STATE
        0 root     no     active
244257133 longusername    yes    active

2 users listed.
        `
        const results = loginctlParser(input)
        expect(results).to.have.length(2)
        
        const secondResult = results[1]
        expect(secondResult.uid).to.equal('244257133')
        expect(secondResult.user).to.equal('longusername')
        expect(secondResult.linger).to.equal('yes')
        expect(secondResult.state).to.equal('active')
    })
})
