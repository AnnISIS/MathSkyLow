import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '初中数学语音学习',
  description: '和AI老师语音对话学习数学',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body>
        <nav className="border-b bg-white">
          <div className="container mx-auto px-4 py-4">
            <a href="/" className="text-xl font-bold">
              📚 初中数学学习
            </a>
          </div>
        </nav>
        {children}
      </body>
    </html>
  )
}
