// Build details shown in the app footer: version from package.json, short commit, build time.
// The commit comes from CI variables, then git, then the .git folder itself (Docker images often lack git).
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function commitFromGitDir(root) {
    try {
        const gitDir = path.join(root, '.git');
        const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
        if (!head.startsWith('ref:')) return head;
        const ref = head.slice(5).trim();
        const loose = path.join(gitDir, ref);
        if (fs.existsSync(loose)) return fs.readFileSync(loose, 'utf8').trim();
        const packed = fs.readFileSync(path.join(gitDir, 'packed-refs'), 'utf8');
        const line = packed.split('\n').find((l) => l.endsWith(` ${ref}`));
        return line ? line.split(' ')[0] : null;
    } catch {
        return null;
    }
}

function buildInfo(root) {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    let commit =
        process.env.APP_COMMIT ||
        process.env.GIT_COMMIT ||
        process.env.SOURCE_COMMIT ||
        process.env.GITHUB_SHA ||
        process.env.VERCEL_GIT_COMMIT_SHA ||
        process.env.CF_PAGES_COMMIT_SHA ||
        null;
    if (!commit) {
        try {
            commit = execSync('git rev-parse HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
        } catch {
            commit = commitFromGitDir(root);
        }
    }
    return {
        version: pkg.version,
        commit: commit ? commit.slice(0, 7) : 'unknown',
        builtAt: new Date().toISOString(),
    };
}

module.exports = { buildInfo };
