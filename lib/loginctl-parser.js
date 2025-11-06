'use strict';

/**
 * Parse loginctl list-users output
 * Example input:
 *       UID USER     LINGER STATE
 *         0 root     no     active
 * 244206795 userA    yes    active
 * 244206820 userB    no     closing
 * 
 * 3 users listed.
 */
module.exports = function parseLoginctl(output) {
    const lines = output.split('\n').map(line => line.trim()).filter(line => line)
    
    // Skip header line and summary line (e.g., "6 users listed.")
    const dataLines = lines.slice(1).filter(line => !line.includes('users listed'))
    
    return dataLines.map(line => {
        // Split by whitespace, handling multiple spaces
        const parts = line.split(/\s+/).filter(part => part)
        
        if (parts.length < 4) {
            return null
        }
        
        return {
            uid: parts[0],
            user: parts[1],
            linger: parts[2],
            state: parts[3]
        }
    }).filter(entry => entry !== null)
}
