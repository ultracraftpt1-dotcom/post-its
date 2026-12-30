import type { ReactNode } from 'react'

const icon = (children: ReactNode) => () => (
  <svg
    width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
  >
    {children}
  </svg>
)

export const PlusIcon = icon(<path d="M10 4v12M4 10h12" />)
export const UndoIcon = icon(<path d="M7 4 3.5 7.5 7 11M3.5 7.5H12a4.25 4.25 0 0 1 0 8.5H8" />)
export const RedoIcon = icon(<path d="m13 4 3.5 3.5L13 11M16.5 7.5H8A4.25 4.25 0 0 0 8 16h4" />)
export const FitIcon = icon(<path d="M3.5 7V5A1.5 1.5 0 0 1 5 3.5h2M13 3.5h2A1.5 1.5 0 0 1 16.5 5v2M16.5 13v2a1.5 1.5 0 0 1-1.5 1.5h-2M7 16.5H5A1.5 1.5 0 0 1 3.5 15v-2" />)
export const MoreIcon = icon(<path strokeWidth="2.5" d="M4.5 10h.01M10 10h.01M15.5 10h.01" />)
export const ExportIcon = icon(<path d="M10 12.5V3M6.5 6.5 10 3l3.5 3.5M4 11v4a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 15v-4" />)
export const ImportIcon = icon(<path d="M10 3v9.5M6.5 9l3.5 3.5L13.5 9M4 11v4a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 15v-4" />)
export const ImageIcon = icon(<path d="M5 3.5h10A1.5 1.5 0 0 1 16.5 5v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V5A1.5 1.5 0 0 1 5 3.5ZM7.5 7.5h.01M3.5 13.5l3.5-3 3 2.5 3-3.5 3.5 3.5" />)
export const TrashIcon = icon(<path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.7 9.6A1.5 1.5 0 0 0 7.2 16.5h5.6a1.5 1.5 0 0 0 1.5-1.4l.7-9.6" />)
export const CloseIcon = icon(<path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />)
export const BackIcon = icon(<path d="M12 4.5 6.5 10l5.5 5.5" />)
export const AudioIcon = icon(<path d="M10 3a2.25 2.25 0 0 1 2.25 2.25v4a2.25 2.25 0 0 1-4.5 0v-4A2.25 2.25 0 0 1 10 3ZM5 9.25a5 5 0 0 0 10 0M10 14.25V17" />)
export const TableIcon = icon(<path d="M5 3.5h10A1.5 1.5 0 0 1 16.5 5v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V5A1.5 1.5 0 0 1 5 3.5ZM3.5 8h13M3.5 12.25h13M10 8v8.5" />)
export const InsertIcon = icon(<path d="M3.5 4h5v5h-5ZM11.5 4h5v5h-5ZM3.5 12h5v5h-5ZM14 11.5v6M11 14.5h6" />)
export const TagIcon = icon(<path d="M3.5 4.75v5.1c0 .4.15.78.44 1.06l5.6 5.6a1.5 1.5 0 0 0 2.12 0l4.85-4.85a1.5 1.5 0 0 0 0-2.12l-5.6-5.6a1.5 1.5 0 0 0-1.06-.44h-5.1c-.7 0-1.25.55-1.25 1.25ZM7.25 7.25h.01" />)
export const SearchIcon = icon(<path d="M9 3.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM13 13l3.5 3.5" />)
export const CrowdIcon = icon(<path d="M10 3v2.5M10 14.5V17M3 10h2.5M14.5 10H17M10 7.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5Z" />)
export const PlayIcon = icon(<path fill="currentColor" d="M7 4.5v11l8.5-5.5Z" />)
export const PauseIcon = icon(<path strokeWidth="3" d="M7 5v10M13 5v10" />)
export const RowAddIcon = icon(<path d="M3.5 3.5h13V9h-13ZM10 11.5v5M7.5 14h5" />)
export const RowRemoveIcon = icon(<path d="M3.5 3.5h13V9h-13ZM7.5 14h5" />)
export const ColumnAddIcon = icon(<path d="M3.5 3.5H9v13H3.5ZM14 7.5v5M11.5 10h5" />)
export const ColumnRemoveIcon = icon(<path d="M3.5 3.5H9v13H3.5ZM11.5 10h5" />)
export const CornersIcon = icon(<path d="M3.5 8V6A2.5 2.5 0 0 1 6 3.5h2M12 3.5h4.5V8M16.5 12l-4.5 4.5M8 16.5H3.5V12" />)
export const BoldIcon = icon(<path strokeWidth="2.2" d="M6 4h4.25a2.9 2.9 0 0 1 0 5.8H6ZM6 9.8h5a3.1 3.1 0 0 1 0 6.2H6Z" />)
export const ItalicIcon = icon(<path d="M8.5 4h6M5.5 16h6M11.5 4l-3 12" />)
export const UnderlineIcon = icon(<path d="M6 3.5V9a4 4 0 0 0 8 0V3.5M5 16.5h10" />)
export const DashedIcon = icon(<path d="M6 3.5V8.5a4 4 0 0 0 8 0V3.5M3.5 16.5h2.5M8.750 16.5h2.5M14 16.5h2.5" />)
export const StrikeIcon = icon(<path d="M3.5 10h13M13.5 6.5C13 4.8 11.7 4 10 4 8 4 6.5 5 6.5 6.8c0 .8.3 1.4.8 1.9M6.3 13.2c.4 1.8 1.9 2.8 3.8 2.8 2.1 0 3.7-1.1 3.7-3 0-.4-.1-.8-.2-1.1" />)
export const cornerIcons = {
  square: icon(<path d="M4 4.5h11.5V16" />),
  round: icon(<path d="M4 4.5h3.5a8 8 0 0 1 8 8V16" />),
  fold: icon(<path d="M4 4.5h5.5l6 6V16M9.5 4.5v6h6" />),
  cut: icon(<path d="M4 4.5h4.5l7 7V16" />),
}
export const lineIcons = {
  dashed: icon(<path d="M2.5 10h3M8.5 10h3M14.5 10h3" />),
  solid: icon(<path d="M2.5 10h15" />),
  dotted: icon(<path strokeWidth="2.2" d="M3 10h.01M7.7 10h.01M12.3 10h.01M17 10h.01" />),
}
