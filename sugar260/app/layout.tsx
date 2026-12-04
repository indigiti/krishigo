import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Sugar260 | Sugar Market Intelligence',description:'Independent historical sugar market review',robots:{index:false,follow:false,noarchive:true}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
