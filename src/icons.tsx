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
