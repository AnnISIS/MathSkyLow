'use client'

import { useRef, forwardRef, useImperativeHandle } from 'react'

interface VideoPlayerProps {
  videoUrl: string
  onTimeUpdate?: (time: number) => void
}

export interface VideoPlayerRef {
  pause: () => void
  play: () => void
  seekTo: (time: number) => void
  getCurrentTime: () => number
}

const VideoPlayer = forwardRef<VideoPlayerRef, VideoPlayerProps>(
  ({ videoUrl, onTimeUpdate }, ref) => {
    const videoRef = useRef<HTMLVideoElement>(null)

    useImperativeHandle(ref, () => ({
      pause: () => {
        console.log('🎬 VideoPlayer：pause() 被调用')
        if (videoRef.current) {
          videoRef.current.pause()
          console.log('🎬 VideoPlayer：视频已暂停，当前播放状态:', videoRef.current.paused)
        } else {
          console.log('🎬 VideoPlayer：videoRef.current 为 null')
        }
      },
      play: () => {
        console.log('🎬 VideoPlayer：play() 被调用')
        if (videoRef.current) {
          videoRef.current.play()
          console.log('🎬 VideoPlayer：视频已播放，当前播放状态:', videoRef.current.paused)
        } else {
          console.log('🎬 VideoPlayer：videoRef.current 为 null')
        }
      },
      seekTo: (time: number) => {
        if (videoRef.current) {
          videoRef.current.currentTime = time
        }
      },
      getCurrentTime: () => {
        return videoRef.current?.currentTime || 0
      },
    }))

    const handleTimeUpdate = () => {
      if (videoRef.current) {
        onTimeUpdate?.(videoRef.current.currentTime)
      }
    }

    return (
      <div className="w-full h-full bg-black flex items-center justify-center">
        <video
          ref={videoRef}
          src={videoUrl}
          controls
          className="w-full h-full object-contain"
          onTimeUpdate={handleTimeUpdate}
          onPlay={() => console.log('🎬 视频：onPlay 事件触发')}
          onPause={() => console.log('🎬 视频：onPause 事件触发')}
          playsInline
        >
          您的浏览器不支持视频播放
        </video>
      </div>
    )
  }
)

VideoPlayer.displayName = 'VideoPlayer'
export default VideoPlayer
