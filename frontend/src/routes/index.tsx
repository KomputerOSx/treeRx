import { createFileRoute } from '@tanstack/react-router'
import { useState, useRef, useMemo, useCallback, useEffect } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  createColumnHelper,
  flexRender,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import { GetDrives, ReadDrive } from '../../wailsjs/go/main/App'
import {
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/')({
  component: RouteComponent,
})

interface TreeNode {
  id: string
  name: string
  path?: string
  size: number
  allocated: number
  files: number
  folders: number
  color: string
  children?: TreeNode[]
  expanded?: boolean
  depth?: number
}

interface DriveInfo {
  total: number
  used: number
}

function flattenTree(nodes: TreeNode[], result: TreeNode[] = []): TreeNode[] {
  for (const node of nodes) {
    result.push(node)
    if (node.expanded && node.children) flattenTree(node.children, result)
  }
  return result
}

function formatSize(gb: number): string {
  if (gb < 0.001) return `${(gb * 1024 * 1024).toFixed(0)} KB`
  if (gb < 1) return `${(gb * 1024).toFixed(1)} MB`
  return `${gb.toFixed(gb < 10 ? 2 : 1)} GB`
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`
  return n.toString()
}

const FolderIcon = ({ color, open }: { color: string; open?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
    {open ? (
      <>
        <path d="M1 3.5C1 2.948 1.448 2.5 2 2.5H5.5L6.5 3.5H12C12.552 3.5 13 3.948 13 4.5V10.5C13 11.052 12.552 11.5 12 11.5H2C1.448 11.5 1 11.052 1 10.5V3.5Z" fill={color} opacity="0.8" />
        <path d="M1 5.5H13L12 11.5H2L1 5.5Z" fill={color} />
      </>
    ) : (
      <path d="M1 3.5C1 2.948 1.448 2.5 2 2.5H5.5L6.5 3.5H12C12.552 3.5 13 3.948 13 4.5V10.5C13 11.052 12.552 11.5 12 11.5H2C1.448 11.5 1 11.052 1 10.5V3.5Z" fill={color} />
    )}
  </svg>
)

const FileIcon = ({ color }: { color: string }) => (
  <svg width="12" height="14" viewBox="0 0 12 14" fill="none" style={{ flexShrink: 0 }}>
    <path d="M1 1C1 0.448 1.448 0 2 0H7.5L11 3.5V13C11 13.552 10.552 14 10 14H2C1.448 14 1 13.552 1 13V1Z" fill={color} opacity="0.7" />
    <path d="M7.5 0L11 3.5H7.5V0Z" fill={color} opacity="0.4" />
  </svg>
)

const colHelper = createColumnHelper<TreeNode>()

function RouteComponent() {
  const [tree, setTree] = useState<TreeNode[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [drives, setDrives] = useState<string[]>([])
  const [selectedDrive, setSelectedDrive] = useState<string>('')
  const [scanning, setScanning] = useState(false)
  const [driveInfo, setDriveInfo] = useState<DriveInfo | null>(null)
  const [scanTime, setScanTime] = useState<number | null>(null)

  const flat = useMemo(() => flattenTree(tree), [tree])
  const totalFiles = useMemo(() => tree[0]?.files ?? 0, [tree])
  const totalFolders = useMemo(() => tree[0]?.folders ?? 0, [tree])
  const rootSize = useMemo(() => driveInfo?.total ?? tree[0]?.size ?? 0, [driveInfo, tree])

  useEffect(() => {
    async function load() {
      const result = await GetDrives()
      setDrives(result)
    }
    load()
  }, [])

  const handleScan = useCallback(async () => {
    setScanning(true)
    setTree([])
    setSelectedId(null)
    setDriveInfo(null)
    setScanTime(null)
    try {
      const result = await ReadDrive(selectedDrive)
      console.log(result)
    } catch (err) {
      console.error(err)
    } finally {
      setScanning(false)
    }
  }, [selectedDrive])

  const toggleExpand = useCallback((id: string) => {
    setTree(prev => {
      function toggle(nodes: TreeNode[]): TreeNode[] {
        return nodes.map(n => {
          if (n.id === id) return { ...n, expanded: !n.expanded }
          if (n.children) return { ...n, children: toggle(n.children) }
          return n
        })
      }
      return toggle(prev)
    })
  }, [])

  const columns = useMemo(() => [
    colHelper.accessor('name', {
      header: 'Name',
      size: 280,
      minSize: 120,
      cell: ({ row }) => {
        const node = row.original
        const indent = (node.depth ?? 0) * 16 + 4
        const hasChildren = !!node.children?.length
        const isFile = node.files === 1 && node.folders === 0
        return (
          <div className="flex items-center gap-1 overflow-hidden h-5" style={{ paddingLeft: indent }}>
            <span style={{ color: '#52525b', fontSize: 10, width: 10, flexShrink: 0 }}>
              {hasChildren ? (node.expanded ? '▾' : '▸') : ''}
            </span>
            {isFile
              ? <FileIcon color={node.color} />
              : <FolderIcon color={node.color} open={node.expanded} />}
            <span className="truncate" style={{ marginLeft: 4, fontSize: 11 }}>{node.name}</span>
          </div>
        )
      },
    }),
    colHelper.accessor('path', {
      header: 'Path',
      size: 260,
      minSize: 80,
      cell: ({ getValue }) => (
        <span className="truncate block" style={{ fontSize: 11, color: '#52525b' }}>
          {getValue() ?? '—'}
        </span>
      ),
    }),
    colHelper.accessor('size', {
      header: 'Size',
      size: 90,
      minSize: 55,
      cell: ({ getValue }) => formatSize(getValue()),
    }),
    colHelper.display({
      id: 'pctDrive',
      header: '% Drive',
      size: 80,
      minSize: 55,
      cell: ({ row }) => {
        if (!rootSize) return <span style={{ color: '#3f3f46' }}>—</span>
        const pct = (row.original.size / rootSize) * 100
        const label = pct < 0.1 ? '<0.1%' : `${pct.toFixed(1)}%`
        return (
          <div className="flex items-center justify-end gap-1.5 pr-2">
            <div style={{ width: 36, height: 4, background: '#2a2a2a', borderRadius: 2, overflow: 'hidden', flexShrink: 0 }}>
              <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: row.original.color, borderRadius: 2 }} />
            </div>
            <span style={{ fontSize: 11, color: '#71717a', minWidth: 36, textAlign: 'right' }}>{label}</span>
          </div>
        )
      },
    }),
  ], [rootSize])

  const table = useReactTable({
    data: flat,
    columns,
    getCoreRowModel: getCoreRowModel(),
    columnResizeMode: 'onChange',
    defaultColumn: { minSize: 40 },
  })

  const { rows } = table.getRowModel()
  const scrollRef = useRef<HTMLDivElement>(null)

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 20,
    overscan: 25,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const totalVirtualHeight = rowVirtualizer.getTotalSize()
  const paddingTop = virtualRows.length > 0 ? (virtualRows[0]?.start ?? 0) : 0
  const paddingBottom = virtualRows.length > 0
    ? totalVirtualHeight - (virtualRows[virtualRows.length - 1]?.end ?? 0)
    : 0

  const hasData = tree.length > 0
  const usedSize = driveInfo?.used ?? null
  const totalSize = driveInfo?.total ?? null
  const usedPct = usedSize && totalSize ? (usedSize / totalSize * 100).toFixed(1) : null

  const cellColor = (colId: string, isSelected: boolean): string => {
    if (!isSelected) {
      if (colId === 'name') return '#d4d4d8'
      if (colId === 'size') return '#a1a1aa'
      return '#52525b'
    }
    if (colId === 'name') return '#bfdbfe'
    if (colId === 'pctDrive') return 'inherit'
    return '#93c5fd'
  }

  useEffect(() => {
    async function load() {
      const result = await GetDrives()
      setDrives(result)
    }
    load()
  }, [])

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden select-none"
      style={{ background: '#0f0f0f', color: '#d4d4d8', fontFamily: "'Inter Variable', sans-serif", fontSize: '12px' }}
    >
      {/* Title Bar */}
      <div
        className="flex items-center gap-3 px-3 shrink-0"
        style={{ height: 36, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a' }}
      >
        <span style={{ fontFamily: 'Mogilte, sans-serif', fontWeight: 400, fontSize: 20, letterSpacing: '-0.01em', lineHeight: 1, flexShrink: 0 }}>
          <span style={{ color: '#ffffff' }}>Tree</span>
          <span style={{ color: '#3b82f6' }}>Rx</span>
        </span>

        <div style={{ width: 1, height: 18, background: '#2d2d2d', flexShrink: 0 }} />

        <select
          value={selectedDrive}
          onChange={e => setSelectedDrive(e.target.value)}
          disabled={scanning}
          style={{
            height: 26,
            minWidth: 72,
            fontSize: 12,
            background: '#242424',
            border: '1px solid #3a3a3a',
            color: selectedDrive ? '#d4d4d8' : '#52525b',
            borderRadius: 4,
            padding: '0 6px',
            outline: 'none',
            cursor: scanning ? 'not-allowed' : 'pointer',
          }}
        >
          <option value="" disabled>Drive</option>
          {drives.map(d => <option key={d} value={d}>{d}</option>)}
        </select>

        <Button
          onClick={handleScan}
          disabled={scanning}
          size="xs"
          className="gap-1.5 h-[26px] text-xs rounded"
        >
          {scanning ? (
            <>
              <svg width="11" height="11" viewBox="0 0 11 11" fill="none" style={{ animation: 'spin 1s linear infinite' }}>
                <circle cx="5.5" cy="5.5" r="4" stroke="currentColor" strokeWidth="1.5" strokeDasharray="20" strokeDashoffset="8" strokeLinecap="round" />
              </svg>
              Scanning…
            </>
          ) : (
            <>
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M7.5 7.5L10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              Scan
            </>
          )}
        </Button>
      </div>

      {/* Table */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto"
        style={{ background: '#161616' }}
      >
        <table
          style={{
            tableLayout: 'fixed',
            width: table.getTotalSize(),
            borderCollapse: 'collapse',
          }}
        >
          <colgroup>
            {table.getVisibleLeafColumns().map(col => (
              <col key={col.id} style={{ width: col.getSize() }} />
            ))}
          </colgroup>

          <TableHeader
            className="[&_tr]:border-0"
            style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1a1a1a' }}
          >
            {table.getHeaderGroups().map(hg => (
              <TableRow
                key={hg.id}
                className="hover:bg-transparent border-0"
                style={{ borderBottom: '1px solid #2a2a2a' }}
              >
                {hg.headers.map(header => (
                  <TableHead
                    key={header.id}
                    className="whitespace-nowrap font-medium"
                    style={{
                      position: 'relative',
                      width: header.getSize(),
                      height: 22,
                      padding: '0 8px',
                      textAlign: header.column.id === 'name' ? 'left' : 'right',
                      color: '#71717a',
                      fontSize: 11,
                      borderRight: '1px solid #2d2d2d',
                      userSelect: 'none',
                      verticalAlign: 'middle',
                    }}
                  >
                    <span className="flex items-center gap-0.5" style={{ justifyContent: header.column.id === 'name' ? 'flex-start' : 'flex-end' }}>
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.id === 'size' && <span style={{ color: '#3b82f6', fontSize: 9 }}>▼</span>}
                    </span>

                    {/* Resize handle */}
                    <div
                      onMouseDown={header.getResizeHandler()}
                      onTouchStart={header.getResizeHandler()}
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        bottom: 0,
                        width: 4,
                        cursor: 'col-resize',
                        background: header.column.getIsResizing() ? '#3b82f6' : 'transparent',
                        transition: 'background 100ms',
                        zIndex: 1,
                      }}
                      onMouseEnter={e => {
                        if (!header.column.getIsResizing())
                          e.currentTarget.style.background = '#3b82f670'
                      }}
                      onMouseLeave={e => {
                        if (!header.column.getIsResizing())
                          e.currentTarget.style.background = 'transparent'
                      }}
                    />
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody className="[&_tr:last-child]:border-0">
            {!hasData && !scanning && (
              <tr>
                <td colSpan={columns.length} style={{ padding: 0 }}>
                  <div className="flex flex-col items-center justify-center gap-2" style={{ height: 200, color: '#3f3f46' }}>
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" opacity="0.4">
                      <circle cx="14" cy="14" r="9" stroke="#71717a" strokeWidth="2" />
                      <path d="M20.5 20.5L27 27" stroke="#71717a" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <span style={{ fontSize: 12, color: '#52525b' }}>Select a drive and click Scan</span>
                  </div>
                </td>
              </tr>
            )}

            {paddingTop > 0 && (
              <tr aria-hidden><td colSpan={columns.length} style={{ height: paddingTop, padding: 0 }} /></tr>
            )}

            {virtualRows.map(vRow => {
              const row = rows[vRow.index]
              const node = row.original
              const isSelected = node.id === selectedId
              const isHovered = node.id === hoveredId
              const hasChildren = !!node.children?.length

              return (
                <TableRow
                  key={row.id}
                  className="border-0"
                  style={{
                    height: 20,
                    background: isSelected
                      ? '#1e3a5f'
                      : isHovered
                        ? '#202020'
                        : vRow.index % 2 === 0 ? '#161616' : '#181818',
                    borderBottom: '1px solid #1d1d1d',
                    color: isSelected ? '#bfdbfe' : '#d4d4d8',
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    setSelectedId(node.id)
                    if (hasChildren) toggleExpand(node.id)
                  }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {row.getVisibleCells().map(cell => (
                    <TableCell
                      key={cell.id}
                      style={{
                        height: 20,
                        padding: cell.column.id === 'name' ? '0' : '0 8px 0 0',
                        overflow: 'hidden',
                        textAlign: cell.column.id === 'name' ? 'left' : 'right',
                        fontSize: 11,
                        color: cellColor(cell.column.id, isSelected),
                        verticalAlign: 'middle',
                        borderRight: '1px solid #1d1d1d',
                      }}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}

            {paddingBottom > 0 && (
              <tr aria-hidden><td colSpan={columns.length} style={{ height: paddingBottom, padding: 0 }} /></tr>
            )}
          </TableBody>
        </table>
      </div>

      {/* Status Bar */}
      <div
        className="flex items-center justify-between px-3 shrink-0"
        style={{ height: 22, background: '#1a1a1a', borderTop: '1px solid #2a2a2a' }}
      >
        {hasData && usedSize && totalSize && usedPct ? (
          <>
            <div className="flex items-center gap-4">
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Total: <span style={{ color: '#a1a1aa' }}>{formatSize(totalSize)}</span>
              </span>
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Used: <span style={{ color: '#3b82f6' }}>{formatSize(usedSize)}</span>
                <span style={{ color: '#3f3f46' }}> ({usedPct}%)</span>
              </span>
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Free: <span style={{ color: '#22c55e' }}>{formatSize(totalSize - usedSize)}</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <div className="rounded overflow-hidden" style={{ width: 100, height: 6, background: '#2a2a2a' }}>
                  <div className="h-full rounded" style={{ width: `${usedPct}%`, background: 'linear-gradient(90deg, #1d4ed8, #3b82f6)' }} />
                </div>
                <span style={{ color: '#3f3f46', fontSize: 10 }}>{usedPct}%</span>
              </div>
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Files: <span style={{ color: '#a1a1aa' }}>{formatCount(totalFiles)}</span>
              </span>
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Folders: <span style={{ color: '#a1a1aa' }}>{formatCount(totalFolders)}</span>
              </span>
              <span style={{ color: '#3f3f46', fontSize: 11 }}>|</span>
              <span style={{ color: '#52525b', fontSize: 11 }}>
                Scan time: <span style={{ color: '#a1a1aa' }}>{scanTime != null ? `${scanTime.toFixed(1)}s` : '—'}</span>
              </span>
            </div>
          </>
        ) : (
          <span style={{ color: '#3f3f46', fontSize: 11 }}>
            {scanning ? `Scanning ${selectedDrive}…` : 'Ready'}
          </span>
        )}
      </div>
    </div>
  )
}
