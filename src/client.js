// Client half of the DSH Workspace Tree plugin (layout A2).
// A left-docked file tree between the built-in sidebar and the conversation:
//   - toggle entry: sidebar.footer.action (left rail foot, VSCode-activity-bar style)
//   - panel: fixed, anchored to the sidebar column's right edge
//   - layout push: the center column's grid item gets margin-left = panel width,
//     so only the chat column narrows (the built-in sidebar never moves)
//   - tree data: package-private RPC to the Host half (tree.root / tree.list /
//     tree.read / tree.write)
//   - hierarchy: the root's DIRECT children render at the top level (no wrapper
//     node), matching the workspace import view.
//   - interaction: single click on the arrow toggles a folder; a single row
//     click selects; double-click toggles folders and opens files in the
//     in-panel preview/editor (tab chips switch between tree and files; each
//     file chip carries its own close button).
//   - persistence: panel open state, width, expanded folders, open files and
//     the active view survive panel close/reopen and page reloads (localStorage).
// Colors follow the official DSH theme tokens (Theme.listTokens + product css).
return {
  apply(ctx) {
    const slots = ctx.get('slots')
    if (slots === undefined) return
    const sessions = ctx.get('sessions')

    const PANEL_MIN = 200
    const PANEL_MAX = 560
    const PANEL_DEFAULT = 280
    const STORAGE_KEY = 'dsw-workspace-tree:v1'

    // module-level caches: directory listings survive component remounts
    const childrenCache = new Map() // path -> { entries?, error? }
    const initialState = loadState() // read once per client run

    function loadState() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return null
        const data = JSON.parse(raw)
        if (!data || typeof data !== 'object') return null
        return data
      } catch (err) {
        return null
      }
    }
    function saveState(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      } catch (err) { /* storage unavailable: keep running without persistence */ }
    }

    // ---- static styles (auto-removed when the Client run stops) ----
    ctx.effect(() => styles.insert(`
.dsw-tree-toggle{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border:none;background:transparent;color:var(--dsw-alias-label-primary, #1f2329);cursor:pointer;font:inherit;border-radius:6px;}
.dsw-tree-toggle:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));}
.dsw-tree-panel{position:fixed;top:0;bottom:0;z-index:30;display:flex;flex-direction:column;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1, #f5f6f7);color:var(--dsw-alias-label-primary, #1f2329);border-right:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3));box-shadow:var(--dsw-shadow-lv2, 2px 0 16px rgba(0,0,0,.12));overflow:hidden;}
.dsw-tree-header{display:flex;align-items:center;gap:4px;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));flex:none;font-size:13px;font-family:var(--dsw-font-family, inherit);}
.dsw-tree-tabs{display:flex;align-items:center;gap:2px;flex:1;min-width:0;overflow:hidden;}
.dsw-tree-tab{border:none;background:transparent;cursor:pointer;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary, #57606a);padding:3px 8px;border-radius:6px;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;}
.dsw-tree-tab:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-tab[data-active=true]{background:var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.2));color:var(--dsw-alias-label-primary, #1f2329);font-weight:600;}
.dsw-tree-tab-wrap{display:inline-flex;align-items:center;gap:1px;border-radius:6px;max-width:170px;padding:0 2px;flex:none;}
.dsw-tree-tab-wrap:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));}
.dsw-tree-tab-wrap[data-active=true]{background:var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.2));}
.dsw-tree-tab-wrap .dsw-tree-tab{padding:3px 4px;max-width:130px;border-radius:4px;background:transparent;}
.dsw-tree-tab-wrap .dsw-tree-tab:hover{background:transparent;}
.dsw-tree-tab-close{border:none;background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary, #57606a);font-size:10px;line-height:1;padding:2px 4px;border-radius:4px;flex:none;opacity:.7;}
.dsw-tree-tab-close:hover{opacity:1;color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-header-btn{border:none;background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary, #57606a);font-size:13px;line-height:1;padding:3px 7px;border-radius:6px;flex:none;}
.dsw-tree-header-btn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-body{flex:1;min-height:0;overflow:auto;padding:6px;font-size:13px;line-height:1.6;font-family:var(--dsw-font-family, inherit);color:var(--dsw-alias-label-primary, #1f2329);background:var(--dsw-alias-bg-layer-1, #f5f6f7);scrollbar-gutter:stable;}
.dsw-tree-body::-webkit-scrollbar{width:10px;}
.dsw-tree-body::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l1, rgba(128,128,128,.4));border-radius:5px;}
.dsw-tree-body::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l1, rgba(128,128,128,.6));}
.dsw-tree-body::-webkit-scrollbar-track{background:transparent;}
.dsw-tree-row{display:flex;align-items:center;gap:4px;padding:1px 6px;border-radius:6px;cursor:pointer;white-space:nowrap;user-select:none;color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-row:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12));}
.dsw-tree-row[data-selected=true]{background:var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.2));}
.dsw-tree-arrow{width:14px;flex:none;text-align:center;opacity:.6;font-size:11px;color:var(--dsw-alias-label-secondary, #57606a);cursor:pointer;border-radius:4px;}
.dsw-tree-arrow:hover{opacity:1;}
.dsw-tree-icon{flex:none;display:inline-flex;color:var(--dsw-alias-label-secondary, #57606a);}
.dsw-tree-name{overflow:hidden;text-overflow:ellipsis;}
.dsw-tree-children{margin-left:14px;}
.dsw-tree-empty,.dsw-tree-loading{padding:6px 8px;color:var(--dsw-alias-label-secondary, #57606a);font-size:12px;}
.dsw-tree-error{padding:6px 8px;color:var(--dsw-alias-state-error-primary, #e5484d);font-size:12px;}
.dsw-tree-resize{position:absolute;top:0;bottom:0;right:-3px;width:6px;cursor:col-resize;z-index:2;}
.dsw-tree-resize:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.25));}
.dsw-tree-editor-wrap{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base, #fff);}
.dsw-tree-editor{flex:1;min-height:0;resize:none;border:none;outline:none;background:transparent;color:var(--dsw-alias-label-primary, #1f2329);font-family:var(--dsw-font-mono, monospace);font-size:12px;line-height:1.6;padding:10px 12px;box-sizing:border-box;white-space:pre;overflow:auto;}
.dsw-tree-editor-footer{display:flex;align-items:center;gap:8px;padding:6px 12px;border-top:1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));flex:none;font-size:12px;font-family:var(--dsw-font-family, inherit);}
.dsw-tree-editor-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary, #57606a);flex:1;}
.dsw-tree-editor-status{color:var(--dsw-alias-label-secondary, #57606a);flex:none;}
.dsw-tree-editor-status[data-tone=error]{color:var(--dsw-alias-state-error-primary, #e5484d);}
.dsw-tree-save{border:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3));background:transparent;color:var(--dsw-alias-label-primary, #1f2329);padding:2px 14px;border-radius:6px;cursor:pointer;font:inherit;font-size:12px;flex:none;}
.dsw-tree-save:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));}
.dsw-tree-save:disabled{opacity:.5;cursor:default;}
#root :has(> [data-slot="conversation"]){transition:margin-left var(--ds-transition-duration-slow, 240ms) var(--ds-ease-in-out, ease);}
`))

    // ---- helpers ----
    const sessionStore = sessions !== undefined ? sessions.list : undefined
    function currentSessionId() {
      try {
        const snap = sessionStore && typeof sessionStore.getSnapshot === 'function'
          ? sessionStore.getSnapshot()
          : undefined
        return snap ? snap.current : undefined
      } catch (err) {
        return undefined
      }
    }
    function clampWidth(w) {
      return Math.min(PANEL_MAX, Math.max(PANEL_MIN, Math.round(w)))
    }
    function truncatePath(p) {
      if (!p) return ''
      const parts = p.split(/[\\/]/).filter(Boolean)
      if (parts.length <= 3) return p
      return '…/' + parts.slice(parts.length - 2).join('/')
    }
    function basename(p) {
      if (!p) return ''
      const parts = p.split(/[\\/]/).filter(Boolean)
      return parts[parts.length - 1] || p
    }
    function svgIcon(d) {
      return React.createElement('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }, React.createElement('path', { d: d }))
    }
    const ICON_FOLDER = 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'
    const ICON_FILE = 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6'
    const ICON_FOLDERTREE = 'M8 5H6a2 2 0 0 0-2 2v9m4-6h12m-12 8h6m2-14h4a2 2 0 0 1 2 2v2m0 0v8a2 2 0 0 1-2 2h-4'

    // ---- one tree node (expansion lifted to the controller) ----
    function TreeNode(props) {
      const node = props.node
      const isDir = node.type === 'directory'
      const expanded = props.expanded === true
      const [children, setChildren] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState(null)

      const loadChildren = () => {
        const cached = childrenCache.get(node.path)
        if (cached) {
          setChildren(cached.entries || [])
          if (cached.error) setError(cached.error)
          return
        }
        if (children !== null || loading) return
        setLoading(true)
        host.call('tree.list', { path: node.path }).then((res) => {
          if (res && res.error) {
            setError(res.error)
            childrenCache.set(node.path, { error: res.error, entries: [] })
          } else {
            const entries = (res && res.entries) || []
            setChildren(entries)
            childrenCache.set(node.path, { entries })
          }
          setLoading(false)
        }).catch((err) => {
          setError(String((err && err.message) || err))
          setLoading(false)
        })
      }

      // On mount, an expanded (restored) directory — or one with cached
      // entries — must load its children immediately, or the row would show
      // the '…' placeholder forever.
      React.useEffect(() => {
        if (isDir && (props.expanded === true || childrenCache.has(node.path))) loadChildren()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      const toggle = (ev) => {
        if (ev) ev.stopPropagation()
        if (!isDir) return
        if (children === null && !loading) loadChildren()
        props.onToggle(node.path)
      }
      const onRowClick = () => {
        // single click only selects the row
        props.onSelect(node)
      }
      const onRowDoubleClick = (ev) => {
        // double click acts: folders toggle, files open in the editor
        if (isDir) return toggle(ev)
        props.onOpen(node)
      }

      const row = React.createElement('div', {
        className: 'dsw-tree-row',
        'data-selected': props.selected ? 'true' : 'false',
        onClick: onRowClick,
        onDoubleClick: onRowDoubleClick,
        title: node.path,
      }, [
        React.createElement('span', {
          className: 'dsw-tree-arrow',
          key: 'a',
          onClick: toggle,
        }, isDir ? (expanded ? '▾' : '▸') : ''),
        React.createElement('span', { className: 'dsw-tree-icon', key: 'i' },
          svgIcon(isDir ? ICON_FOLDER : ICON_FILE)),
        React.createElement('span', { className: 'dsw-tree-name', key: 'n' },
          node.name + (isDir ? '/' : '')),
      ])

      const kids = []
      if (isDir && expanded) {
        if (loading) kids.push(React.createElement('div', { className: 'dsw-tree-loading', key: 'l' }, '加载中…'))
        else if (error) kids.push(React.createElement('div', { className: 'dsw-tree-error', key: 'e' }, error))
        else if (children === null) kids.push(React.createElement('div', { className: 'dsw-tree-loading', key: 'l' }, '…'))
        else if (children.length === 0) kids.push(React.createElement('div', { className: 'dsw-tree-empty', key: 'e' }, '空目录'))
        else kids.push(React.createElement('div', { className: 'dsw-tree-children', key: 'c' },
          children.map((child) => React.createElement(TreeNode, {
            key: child.path,
            node: child,
            expanded: props.expandedPaths.indexOf(child.path) !== -1,
            expandedPaths: props.expandedPaths,
            selected: props.selected === child.path,
            onToggle: props.onToggle,
            onSelect: props.onSelect,
            onOpen: props.onOpen,
          }))))
      }

      return React.createElement('div', null, [row].concat(kids))
    }

    // ---- root level: render the workspace's DIRECT children (no wrapper) ----
    function RootTree(props) {
      const [children, setChildren] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState(null)
      const elRef = React.useRef(null)
      const restoredRef = React.useRef(false)

      React.useEffect(() => {
        let alive = true
        const cached = childrenCache.get(props.root)
        if (cached) {
          if (cached.error) setError(cached.error)
          setChildren(cached.entries || [])
          return () => { alive = false }
        }
        setLoading(true)
        setError(null)
        setChildren(null)
        host.call('tree.list', { path: props.root }).then((res) => {
          if (!alive) return
          if (res && res.error) {
            setError(res.error)
            childrenCache.set(props.root, { error: res.error, entries: [] })
          } else {
            const entries = (res && res.entries) || []
            setChildren(entries)
            childrenCache.set(props.root, { entries })
          }
          setLoading(false)
        }).catch((err) => {
          if (!alive) return
          setError(String((err && err.message) || err))
          setLoading(false)
        })
        return () => { alive = false }
      }, [props.root])

      // restore the saved scroll position; keep re-applying for a bounded
      // number of frames while deep directories load asynchronously, until
      // the target is reachable — then stop so user scrolling is never fought.
      React.useEffect(() => {
        const el = elRef.current
        if (!el) return
        const top = typeof props.initialScroll === 'number' ? props.initialScroll : 0
        if (top <= 0) {
          restoredRef.current = true
          return
        }
        let raf = null
        let frames = 0
        const apply = () => {
          if (restoredRef.current || frames >= 300) {
            restoredRef.current = true
            return
          }
          frames++
          const max = el.scrollHeight - el.clientHeight
          if (max > 0) {
            if (top < max) {
              el.scrollTop = top
              restoredRef.current = true
              return
            }
            el.scrollTop = max
          }
          raf = requestAnimationFrame(apply)
        }
        raf = requestAnimationFrame(apply)
        return () => { if (raf !== null) cancelAnimationFrame(raf) }
      }, [])

      let content
      if (loading) content = React.createElement('div', { className: 'dsw-tree-loading' }, '加载中…')
      else if (error) content = React.createElement('div', { className: 'dsw-tree-error' }, error)
      else if (children === null) content = null
      else if (children.length === 0) content = React.createElement('div', { className: 'dsw-tree-empty' }, '空目录')
      else content = React.createElement('div', { className: 'dsw-tree-children' },
        children.map((child) => React.createElement(TreeNode, {
          key: child.path,
          node: child,
          expanded: props.expandedPaths.indexOf(child.path) !== -1,
          expandedPaths: props.expandedPaths,
          selected: props.selected === child.path,
          onToggle: props.onToggle,
          onSelect: props.onSelect,
          onOpen: props.onOpen,
        })))

      return React.createElement('div', {
        className: 'dsw-tree-body',
        ref: (el) => { elRef.current = el },
        onScroll: (e) => props.onScroll(e.currentTarget.scrollTop),
      }, content)
    }

    // ---- plain-text preview/editor ----
    function EditorView(props) {
      const file = props.file
      const onKeyDown = (e) => {
        if (e.ctrlKey && (e.key === 's' || e.key === 'S')) {
          e.preventDefault()
          props.onSave(file)
        }
      }
      const status = file.loading
        ? '加载中…'
        : file.error
          ? file.error
          : file.saving
            ? '保存中…'
            : file.dirty
              ? '未保存修改（Ctrl+S）'
              : '已保存'
      const textarea = React.createElement('textarea', {
        className: 'dsw-tree-editor',
        value: file.loading ? '' : file.content,
        spellCheck: false,
        readOnly: file.loading,
        onChange: (e) => props.onChange(file.path, e.target.value),
        onKeyDown: onKeyDown,
      })
      const footer = React.createElement('div', { className: 'dsw-tree-editor-footer' }, [
        React.createElement('span', { className: 'dsw-tree-editor-path', key: 'p' }, truncatePath(file.path)),
        React.createElement('span', {
          className: 'dsw-tree-editor-status',
          key: 's',
          'data-tone': file.error ? 'error' : 'normal',
        }, status),
        React.createElement('button', {
          className: 'dsw-tree-save',
          key: 'b',
          onClick: () => props.onSave(file),
          disabled: file.loading || file.saving || !file.dirty,
        }, '保存'),
      ])
      return React.createElement('div', { className: 'dsw-tree-editor-wrap' }, [textarea, footer])
    }

    // ---- the controller: toggle button + fixed panel ----
    function TreePanelController() {
      const saved = initialState
      const [open, setOpen] = React.useState(saved ? saved.open === true : false)
      const [width, setWidth] = React.useState(
        saved && typeof saved.width === 'number' ? clampWidth(saved.width) : PANEL_DEFAULT)
      const [sessionId, setSessionId] = React.useState(undefined)
      const [root, setRoot] = React.useState(null)
      const [left, setLeft] = React.useState(0)
      const [selected, setSelected] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [revision, setRevision] = React.useState(0)
      const [expandedPaths, setExpandedPaths] = React.useState(
        saved && Array.isArray(saved.expanded) ? saved.expanded.filter((p) => typeof p === 'string') : [])
      const savedFiles = saved && Array.isArray(saved.files)
        ? saved.files.filter((p) => typeof p === 'string')
        : []
      const [openFiles, setOpenFiles] = React.useState(
        savedFiles.map((path) => ({
          path,
          name: basename(path),
          content: '',
          savedContent: '',
          dirty: false,
          loading: true,
          saving: false,
          error: null,
        })))
      const [activeView, setActiveView] = React.useState(
        saved && typeof saved.active === 'string' ? saved.active : 'tree')
      // tree scroll memory (throttled localStorage writes via rAF)
      const treeScrollRef = React.useRef(saved && typeof saved.scroll === 'number' ? saved.scroll : 0)
      const scrollRafRef = React.useRef(null)

      // restore contents for files that were open before reload
      React.useEffect(() => {
        openFiles.filter((f) => f.loading).forEach((f) => {
          host.call('tree.read', { path: f.path }).then((res) => {
            setOpenFiles((prev) => prev.map((x) => x.path === f.path
              ? (res && res.error
                ? { ...x, loading: false, error: res.error }
                : { ...x, loading: false, content: res.content || '', savedContent: res.content || '' })
              : x))
          }).catch((err) => {
            setOpenFiles((prev) => prev.map((x) => x.path === f.path
              ? { ...x, loading: false, error: String((err && err.message) || err) }
              : x))
          })
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      // persist state (paths only for files, so typing does not rewrite storage)
      const filesKey = openFiles.map((f) => f.path).join('\u0000')
      React.useEffect(() => {
        saveState({
          open,
          width,
          expanded: expandedPaths,
          files: openFiles.map((f) => f.path),
          active: activeView,
          scroll: treeScrollRef.current,
        })
      }, [open, width, expandedPaths, filesKey, activeView])

      // follow the active session
      React.useEffect(() => {
        setSessionId(currentSessionId())
        if (sessionStore && typeof sessionStore.subscribe === 'function') {
          return sessionStore.subscribe(() => setSessionId(currentSessionId()))
        }
      }, [])

      // resolve the tree root for the active session
      React.useEffect(() => {
        let alive = true
        if (sessionId === undefined) {
          setRoot(null)
          return
        }
        host.call('tree.root', { sessionId }).then((res) => {
          if (!alive) return
          if (res && res.error) setError(res.error)
          else setRoot((res && res.root) || null)
        }).catch((err) => {
          if (alive) setError(String((err && err.message) || err))
        })
        return () => { alive = false }
      }, [sessionId])

      // layout push: anchor the panel to the sidebar's right edge and narrow
      // the center column by the panel width while open
      React.useEffect(() => {
        if (!open) return
        const centerCol = document.querySelector('#root :has(> [data-slot="conversation"])')
        const sidebarCol = document.querySelector('#root :has(> [data-slot="sidebar"])')
        const measure = () => {
          const side = sidebarCol || (document.querySelector('[data-slot="sidebar"]') || {}).parentElement || null
          const rect = side ? side.getBoundingClientRect() : null
          setLeft(rect ? rect.right : 0)
        }
        measure()
        if (centerCol) centerCol.style.marginLeft = width + 'px'
        let ro = null
        try {
          ro = new ResizeObserver(measure)
          if (sidebarCol) ro.observe(sidebarCol)
        } catch (err) { /* ResizeObserver unavailable: static measure only */ }
        window.addEventListener('resize', measure)
        return () => {
          if (centerCol) centerCol.style.marginLeft = ''
          if (ro) ro.disconnect()
          window.removeEventListener('resize', measure)
        }
      }, [open, width])

      // drag to resize
      const onResizePointerDown = (ev) => {
        ev.preventDefault()
        ev.currentTarget.setPointerCapture(ev.pointerId)
        const startX = ev.clientX
        const startW = width
        const onMove = (e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          setWidth(clampWidth(startW + (e.clientX - startX)))
        }
        const onUp = (e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
          e.currentTarget.removeEventListener('pointermove', onMove)
          e.currentTarget.removeEventListener('pointerup', onUp)
        }
        ev.currentTarget.addEventListener('pointermove', onMove)
        ev.currentTarget.addEventListener('pointerup', onUp)
      }

      const onSelect = (node) => {
        setSelected(node.path)
      }
      const togglePath = (path) => {
        setExpandedPaths((prev) => (prev.indexOf(path) !== -1
          ? prev.filter((p) => p !== path)
          : prev.concat([path])))
      }
      // remember the tree's scroll position (at most one localStorage write per frame)
      const onTreeScroll = (top) => {
        treeScrollRef.current = top
        if (scrollRafRef.current !== null) return
        scrollRafRef.current = requestAnimationFrame(() => {
          scrollRafRef.current = null
          const s = loadState() || {}
          saveState(Object.assign({}, s, { scroll: treeScrollRef.current }))
        })
      }

      // open a file in the in-panel editor
      const onOpen = (node) => {
        setSelected(node.path)
        const existing = openFiles.find((f) => f.path === node.path)
        if (existing) {
          setActiveView(node.path)
          return
        }
        const file = {
          path: node.path,
          name: node.name,
          content: '',
          savedContent: '',
          dirty: false,
          loading: true,
          saving: false,
          error: null,
        }
        setOpenFiles((prev) => prev.concat([file]))
        setActiveView(node.path)
        host.call('tree.read', { path: node.path }).then((res) => {
          setOpenFiles((prev) => prev.map((f) => f.path === node.path
            ? (res && res.error
              ? { ...f, loading: false, error: res.error }
              : { ...f, loading: false, content: res.content || '', savedContent: res.content || '' })
            : f))
        }).catch((err) => {
          setOpenFiles((prev) => prev.map((f) => f.path === node.path
            ? { ...f, loading: false, error: String((err && err.message) || err) }
            : f))
        })
      }

      const onChange = (path, content) => {
        setOpenFiles((prev) => prev.map((f) => f.path === path
          ? { ...f, content, dirty: content !== f.savedContent }
          : f))
      }

      const onSave = (file) => {
        if (!file || file.loading || file.saving || !file.dirty) return
        setOpenFiles((prev) => prev.map((f) => f.path === file.path
          ? { ...f, saving: true, error: null }
          : f))
        host.call('tree.write', { path: file.path, content: file.content }).then((res) => {
          setOpenFiles((prev) => prev.map((f) => f.path === file.path
            ? (res && res.error
              ? { ...f, saving: false, error: res.error }
              : { ...f, saving: false, savedContent: f.content, dirty: false })
            : f))
        }).catch((err) => {
          setOpenFiles((prev) => prev.map((f) => f.path === file.path
            ? { ...f, saving: false, error: String((err && err.message) || err) }
            : f))
        })
      }

      const closeFile = (path) => {
        setOpenFiles((prev) => prev.filter((f) => f.path !== path))
        if (activeView === path) setActiveView('tree')
      }

      // ---- toggle button (sidebar footer action) ----
      const button = React.createElement('button', {
        className: 'dsw-tree-toggle',
        title: open ? '关闭工作树' : '打开工作树',
        onClick: () => setOpen(!open),
      }, [
        React.createElement('span', { className: 'dsw-tree-icon', key: 'i' }, svgIcon(ICON_FOLDERTREE)),
        React.createElement('span', { key: 't' }, '工作树'),
      ])

      if (!open) return button

      // ---- header: tab chips + actions ----
      const tabs = [
        React.createElement('button', {
          className: 'dsw-tree-tab',
          key: 'tree',
          'data-active': activeView === 'tree' ? 'true' : 'false',
          onClick: () => setActiveView('tree'),
          title: root ? root : '工作树',
        }, '工作树'),
      ].concat(openFiles.map((f) => React.createElement('span', {
        className: 'dsw-tree-tab-wrap',
        key: f.path,
        'data-active': activeView === f.path ? 'true' : 'false',
      }, [
        React.createElement('button', {
          className: 'dsw-tree-tab',
          key: 't',
          onClick: () => setActiveView(f.path),
          title: f.path,
        }, f.name + (f.dirty ? ' ●' : '')),
        React.createElement('button', {
          className: 'dsw-tree-tab-close',
          key: 'x',
          title: '关闭 ' + f.name,
          onClick: (e) => { e.stopPropagation(); closeFile(f.path) },
        }, '✕'),
      ])))

      const header = React.createElement('div', { className: 'dsw-tree-header' }, [
        React.createElement('div', { className: 'dsw-tree-tabs', key: 'tabs' }, tabs),
        activeView === 'tree' ? React.createElement('button', {
          className: 'dsw-tree-header-btn',
          key: 'r',
          title: '刷新',
          onClick: () => { childrenCache.clear(); setRevision(revision + 1) },
        }, '↻') : null,
        React.createElement('button', {
          className: 'dsw-tree-header-btn',
          key: 'p',
          title: '关闭面板',
          onClick: () => setOpen(false),
        }, '×'),
      ])

      // ---- body ----
      let body
      if (activeView !== 'tree') {
        const file = openFiles.find((f) => f.path === activeView)
        if (file) {
          body = React.createElement(EditorView, {
            file: file,
            onChange: onChange,
            onSave: onSave,
          })
        } else {
          body = React.createElement('div', { className: 'dsw-tree-empty' }, '文件已关闭')
        }
      } else if (error) {
        body = React.createElement('div', { className: 'dsw-tree-error' }, error)
      } else if (root === null) {
        body = React.createElement('div', { className: 'dsw-tree-empty' }, '暂无工作区（未选择会话）')
      } else {
        body = React.createElement(RootTree, {
          key: root + '#' + revision,
          root: root,
          expandedPaths: expandedPaths,
          selected: selected,
          initialScroll: treeScrollRef.current,
          onScroll: onTreeScroll,
          onToggle: togglePath,
          onSelect: onSelect,
          onOpen: onOpen,
        })
      }

      const panel = React.createElement('div', {
        className: 'dsw-tree-panel',
        style: { left: left + 'px', width: width + 'px' },
        'data-open': open ? 'true' : 'false',
      }, [
        header,
        body,
        React.createElement('div', {
          className: 'dsw-tree-resize',
          key: 'z',
          onPointerDown: onResizePointerDown,
        }),
      ])

      return React.createElement('div', null, [button, panel])
    }

    // ---- mount the entry ----
    slots.inject('sidebar.footer.action', () => slots.register(
      { name: 'sidebar.footer.action', id: 'dsw-tree-toggle', order: 0, label: () => '工作树' },
      () => React.createElement(TreePanelController),
    ))
  },
}
