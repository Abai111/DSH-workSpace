// Host half of the DSH Workspace Tree plugin.
// Package-private RPC surface for the browser half:
//   tree.root  -> { root }            resolve a session's workspace root
//   tree.list  -> { entries }         list one directory (name/type/absolute path)
//   tree.stat  -> { kind, size }      stat one path (used for file rows)
// Uses ctx.get() with undefined checks (fs / sessions / sandboxPolicy are optional).
return {
  apply(ctx) {
    const READ_LIMIT = 512 * 1024 // 512 KB cap for in-panel preview
    // Resolve the tree root for a session. Preference order:
    //   1) the imported workspace owning this session (workspaceRegistry,
    //      canonical realpath — matches the workspace import exactly);
    //   2) the session's own cwd;
    //   3) the deployment workspace-write root.
    ctx.effect(() => harness.handle('tree.root', async (args) => {
      const sessionId = args && args.sessionId ? args.sessionId : null
      let root = null
      const ws = ctx.get('workspaceRegistry')
      if (sessionId && ws && typeof ws.list === 'function') {
        try {
          const list = ws.list() || []
          for (const w of list) {
            if (w && w.path && w.sessionIds && w.sessionIds.indexOf(sessionId) !== -1) {
              root = w.path
              break
            }
          }
        } catch (err) {
          root = null
        }
      }
      if (!root) {
        const sessions = ctx.get('sessions')
        if (sessionId && sessions) {
          try {
            const s = sessions.get(sessionId)
            root = (s && s.meta && s.meta.cwd) || (s && s.cwd) || null
          } catch (err) {
            root = null
          }
        }
      }
      if (!root) {
        const sp = ctx.get('sandboxPolicy')
        if (sp) root = sp.workspaceRoot || null
      }
      return { root }
    }))

    // List one directory. Returns serializable entries only
    // ({ name, type, path }); never live FsTarget objects.
    ctx.effect(() => harness.handle('tree.list', async (args) => {
      const path = args && args.path ? args.path : null
      if (!path) return { error: 'missing path' }
      const fs = ctx.get('fs')
      if (!fs) return { error: 'fs service unavailable' }
      try {
        const target = await fs.resolve(path)
        const entries = await fs.listDir(target)
        return {
          entries: entries.map((e) => ({
            name: e.name,
            type: e.type,
            path: fs.processPath(e.target),
          })),
        }
      } catch (err) {
        return { error: String((err && err.message) || err) }
      }
    }))

    // Stat one path (kind + byte size for file rows).
    ctx.effect(() => harness.handle('tree.stat', async (args) => {
      const path = args && args.path ? args.path : null
      if (!path) return { error: 'missing path' }
      const fs = ctx.get('fs')
      if (!fs) return { error: 'fs service unavailable' }
      try {
        const target = await fs.resolve(path)
        const info = await fs.stat(target)
        if (!info) return { kind: 'missing' }
        return {
          kind: info.type,
          size: typeof info.size === 'number' ? info.size : null,
        }
      } catch (err) {
        return { error: String((err && err.message) || err) }
      }
    }))

    // Read one text file for preview/editing (size-capped).
    ctx.effect(() => harness.handle('tree.read', async (args) => {
      const path = args && args.path ? args.path : null
      if (!path) return { error: 'missing path' }
      const fs = ctx.get('fs')
      if (!fs) return { error: 'fs service unavailable' }
      try {
        const target = await fs.resolve(path)
        const info = await fs.stat(target)
        if (!info) return { error: 'not found' }
        if (info.type !== 'file') return { error: 'not a file' }
        if (typeof info.size === 'number' && info.size > READ_LIMIT) {
          return { error: '文件过大（>' + Math.round(READ_LIMIT / 1024) + ' KB），暂不支持预览' }
        }
        const content = await fs.readText(target)
        return {
          content,
          size: typeof info.size === 'number' ? info.size : null,
        }
      } catch (err) {
        return { error: String((err && err.message) || err) }
      }
    }))

    // Write a text file (unconditional create-or-replace).
    ctx.effect(() => harness.handle('tree.write', async (args) => {
      const path = args && args.path ? args.path : null
      if (!path) return { error: 'missing path' }
      const content = args && typeof args.content === 'string' ? args.content : null
      if (content === null) return { error: 'missing content' }
      const fs = ctx.get('fs')
      if (!fs) return { error: 'fs service unavailable' }
      try {
        const target = await fs.resolve(path)
        await fs.writeText(target, content)
        return { ok: true }
      } catch (err) {
        return { error: String((err && err.message) || err) }
      }
    }))
  },
}
