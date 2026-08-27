// Client half of the DSH Workspace Tree plugin (layout A2).
// A left-docked file tree between the built-in sidebar and the conversation:
//   - toggle entry: sidebar.footer.action (left rail foot, VSCode-activity-bar style)
//   - panel: fixed, anchored to the sidebar column's right edge
//   - layout push: the center column's grid item gets margin-left = panel width,
//     so only the chat column narrows (the built-in sidebar never moves)
//   - tree data: package-private RPC to the Host half (tree.root / tree.list)
//   - opening a file: workspaces.openPath (the app's single open funnel)
//   - hierarchy: the root's DIRECT children render at the top level (no wrapper
//     node), matching the workspace import view; folders toggle on single click.
// Colors follow the official DSH theme tokens (Theme.listTokens + product css).
return {
  apply(ctx) {
    const slots = ctx.get('slots')
    if (slots === undefined) return
    const sessions = ctx.get('sessions')
    const workspaces = ctx.get('workspaces')

    const PANEL_MIN = 200
    const PANEL_MAX = 560
    const PANEL_DEFAULT = 280

    // ---- static styles (auto-removed when the Client run stops) ----
    ctx.effect(() => styles.insert(`
.dsw-tree-toggle{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border:none;background:transparent;color:var(--dsw-alias-label-primary, #1f2329);cursor:pointer;font:inherit;border-radius:6px;}
.dsw-tree-toggle:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));}
.dsw-tree-panel{position:fixed;top:0;bottom:0;z-index:30;display:flex;flex-direction:column;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1, #f5f6f7);color:var(--dsw-alias-label-primary, #1f2329);border-right:1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3));box-shadow:var(--dsw-shadow-lv2, 2px 0 16px rgba(0,0,0,.12));overflow:hidden;}
.dsw-tree-header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));flex:none;font-weight:600;font-size:13px;font-family:var(--dsw-font-family, inherit);}
.dsw-tree-header-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-header-btn{border:none;background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary, #57606a);font-size:13px;line-height:1;padding:3px 7px;border-radius:6px;}
.dsw-tree-header-btn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.15));color:var(--dsw-alias-label-primary, #1f2329);}
.dsw-tree-body{flex:1;min-height:0;overflow:auto;padding:6px;font-size:13px;line-height:1.6;font-family:var(--dsw-font-family, inherit);color:var(--dsw-alias-label-primary, #1f2329);}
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

    // ---- one tree node (lazy children; single click toggles folders) ----
    function TreeNode(props) {
      const node = props.node
      const isDir = node.type === 'directory'
      const [expanded, setExpanded] = React.useState(false)
      const [children, setChildren] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState(null)

      const loadChildren = () => {
        if (children !== null || loading) return
        setLoading(true)
        host.call('tree.list', { path: node.path }).then((res) => {
          if (res && res.error) {
            setError(res.error)
          } else {
            setChildren((res && res.entries) || [])
          }
          setLoading(false)
        }).catch((err) => {
          setError(String((err && err.message) || err))
          setLoading(false)
        })
      }

      const toggle = (ev) => {
        if (ev) ev.stopPropagation()
        if (!isDir) return
        if (children === null && !loading) loadChildren()
        setExpanded(!expanded)
      }
      const onRowClick = () => {
        // single click only selects the row
        props.onSelect(node)
      }
      const onRowDoubleClick = (ev) => {
        // double click acts: folders toggle, files open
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
            selected: props.selected === child.path,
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

      React.useEffect(() => {
        let alive = true
        setLoading(true)
        setError(null)
        setChildren(null)
        host.call('tree.list', { path: props.root }).then((res) => {
          if (!alive) return
          if (res && res.error) setError(res.error)
          else setChildren((res && res.entries) || [])
          setLoading(false)
        }).catch((err) => {
          if (!alive) return
          setError(String((err && err.message) || err))
          setLoading(false)
        })
        return () => { alive = false }
      }, [props.root])

      if (loading) return React.createElement('div', { className: 'dsw-tree-loading' }, '加载中…')
      if (error) return React.createElement('div', { className: 'dsw-tree-error' }, error)
      if (children === null) return null
      if (children.length === 0) return React.createElement('div', { className: 'dsw-tree-empty' }, '空目录')
      return React.createElement('div', { className: 'dsw-tree-children' },
        children.map((child) => React.createElement(TreeNode, {
          key: child.path,
          node: child,
          selected: props.selected === child.path,
          onSelect: props.onSelect,
          onOpen: props.onOpen,
        })))
    }

    // ---- the controller: toggle button + fixed panel ----
    function TreePanelController() {
      const [open, setOpen] = React.useState(false)
      const [width, setWidth] = React.useState(PANEL_DEFAULT)
      const [sessionId, setSessionId] = React.useState(undefined)
      const [root, setRoot] = React.useState(null)
      const [left, setLeft] = React.useState(0)
      const [selected, setSelected] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [revision, setRevision] = React.useState(0)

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
          setWidth(clampWidth(startW + (startX - e.clientX)))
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
      const onOpen = (node) => {
        setSelected(node.path)
        if (!workspaces) {
          setError('workspaces service unavailable')
          return
        }
        workspaces.openPath(node.path).catch((err) => {
          setError(String((err && err.message) || err))
        })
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

      // ---- panel ----
      const header = React.createElement('div', { className: 'dsw-tree-header' }, [
        React.createElement('span', { className: 'dsw-tree-header-title', key: 't' },
          root ? truncatePath(root) : '工作树'),
        React.createElement('button', {
          className: 'dsw-tree-header-btn',
          key: 'r',
          title: '刷新',
          onClick: () => setRevision(revision + 1),
        }, '↻'),
        React.createElement('button', {
          className: 'dsw-tree-header-btn',
          key: 'x',
          title: '关闭',
          onClick: () => setOpen(false),
        }, '✕'),
      ])

      let body
      if (error) {
        body = React.createElement('div', { className: 'dsw-tree-error' }, error)
      } else if (root === null) {
        body = React.createElement('div', { className: 'dsw-tree-empty' }, '暂无工作区（未选择会话）')
      } else {
        body = React.createElement('div', { className: 'dsw-tree-body' },
          React.createElement(RootTree, {
            key: root + '#' + revision,
            root: root,
            selected: selected,
            onSelect: onSelect,
            onOpen: onOpen,
          }))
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
