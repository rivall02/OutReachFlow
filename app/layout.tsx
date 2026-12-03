import type { Metadata } from 'next';
import './style.css';
export const metadata:Metadata={title:'OutreachFlow',description:'Automasi outreach email satu per satu dengan bukti Gmail yang dapat diverifikasi'};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="id"><body>{children}</body></html>;}
