'use client'

import { useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import VideoPlayer, { VideoPlayerRef } from '@/components/VideoPlayer'
import VoiceChat from '@/components/VoiceChat'

export default function VideoPage() {
  const params = useParams()
  const videoId = params.id as string
  const videoRef = useRef<VideoPlayerRef>(null)
  const [isConnected, setIsConnected] = useState(false)

  const handleJumpToTimestamp = (timestamp: number) => {
    videoRef.current?.seekTo(timestamp)
    videoRef.current?.play()
  }

  const handlePauseVideo = () => {
    console.log('🔴 页面：执行暂停视频')
    if (videoRef.current) {
      videoRef.current.pause()
      console.log('✅ 页面：视频已暂停')
    } else {
      console.log('❌ 页面：videoRef.current 为空')
    }
  }

  const handleResumeVideo = () => {
    console.log('▶️ 页面：执行恢复视频')
    if (videoRef.current) {
      videoRef.current.play()
      console.log('✅ 页面：视频已恢复')
    } else {
      console.log('❌ 页面：videoRef.current 为空')
    }
  }

  const getCurrentTime = () => {
    return videoRef.current?.getCurrentTime() || 0
  }

  const handleConnectionSuccess = () => {
    setIsConnected(true)
    // 连接成功后，自动播放视频
    setTimeout(() => {
      videoRef.current?.play()
    }, 500)
  }

  // 本地视频URL
  const videoUrl = `/videos/video_${videoId}.mp4`

  return (
    <div className="min-h-screen bg-black">
      <div className="relative w-full h-screen">
        {/* 视频播放器 - 全屏 */}
        <div className="absolute inset-0">
          <VideoPlayer ref={videoRef} videoUrl={videoUrl} />
        </div>

        {/* VoiceChat 全屏模式 - 包含 JOIN CALL 和控制条 */}
        <VoiceChat
          videoId={videoId}
          onJumpToTimestamp={handleJumpToTimestamp}
          onPauseVideo={handlePauseVideo}
          onResumeVideo={handleResumeVideo}
          getCurrentTime={getCurrentTime}
          onConnectionSuccess={handleConnectionSuccess}
          fullscreenMode={true}
        />
      </div>
    </div>
  )
}
