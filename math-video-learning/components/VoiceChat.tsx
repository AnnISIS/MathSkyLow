'use client'

import { useState, useEffect, useRef } from 'react'
import { RealtimeClient } from '@/lib/realtime-client'
import { searchKnowledge } from '@/lib/api'

interface VoiceChatProps {
  videoId: string
  onJumpToTimestamp?: (timestamp: number) => void
  onPauseVideo?: () => void
  onResumeVideo?: () => void
  getCurrentTime?: () => number
  onConnectionSuccess?: () => void
  fullscreenMode?: boolean
}

export default function VoiceChat({
  videoId,
  onJumpToTimestamp,
  onPauseVideo,
  onResumeVideo,
  getCurrentTime,
  onConnectionSuccess,
  fullscreenMode = false
}: VoiceChatProps) {
  const [isConnected, setIsConnected] = useState(false)
  const [isTalking, setIsTalking] = useState(false)
  const [isAIAnswering, setIsAIAnswering] = useState(false)
  const [transcript, setTranscript] = useState<Array<{ speaker: string; text: string }>>([])
  const clientRef = useRef<RealtimeClient | null>(null)
  const wasPlayingRef = useRef<boolean>(false)
  const shouldPauseRef = useRef<boolean>(false) // 新增：标记是否应该保持暂停
  const justResumedRef = useRef<boolean>(false) // 标记刚刚发送了继续指令

  const handleMessage = async (event: any) => {
    console.log('收到事件:', event.type)

    // 处理语音转文本（学生说话）
    if (event.type === 'conversation.item.input_audio_transcription.completed') {
      const studentText = event.transcript

      // 检测是否是"继续播放"指令
      const text = studentText.trim().replace(/[，。！？\s]/g, '') // 移除标点和空格
      const resumeKeywords = ['继续', '播放', '下一个', '继续播放', '开始播放', '继续吧', '播放视频', '好的继续', '好继续', 'OK继续', 'ok继续']

      // 如果文本很短（<10个字）且包含关键词，认为是控制指令
      const isResumeCommand = text.length < 10 && resumeKeywords.some(keyword => text.includes(keyword))

      if (isResumeCommand) {
        console.log('🎯 检测到继续播放指令:', studentText)
        console.log('▶️ 恢复视频播放，不触发AI回答')

        // 添加到对话记录（但标记为控制指令）
        setTranscript((prev) => [...prev, { speaker: '你', text: `[控制] ${studentText}` }])

        // 立即停止AI回答状态，防止视频被暂停
        setIsAIAnswering(false)
        justResumedRef.current = true

        // 恢复视频
        wasPlayingRef.current = false
        shouldPauseRef.current = false
        onResumeVideo?.()

        // 取消当前response，阻止AI回答
        if (clientRef.current?.dataChannel?.readyState === 'open') {
          // 方法1：取消response
          clientRef.current.dataChannel.send(JSON.stringify({
            type: 'response.cancel'
          }))
          // 方法2：清除输入缓冲区
          clientRef.current.dataChannel.send(JSON.stringify({
            type: 'input_audio_buffer.clear'
          }))
          console.log('✅ 已取消AI回应并清除缓冲区')
        }

        // 1秒后清除标记，防止影响后续正常提问
        setTimeout(() => {
          justResumedRef.current = false
        }, 1000)
      } else {
        // 正常的提问
        console.log('📝 学生提问:', studentText)
        setTranscript((prev) => [...prev, { speaker: '你', text: studentText }])
      }
    }

    // 处理AI回复文本
    if (event.type === 'response.audio_transcript.done') {
      // 如果刚刚发送了继续指令，忽略AI的回复文本
      if (justResumedRef.current) {
        console.log('⏭️ 忽略继续指令后的AI回复文本')
        return
      }
      setTranscript((prev) => [...prev, { speaker: '沈老师', text: event.transcript }])
    }

    // AI开始回答
    if (event.type === 'response.created') {
      // 如果刚刚发送了继续指令，忽略这次response.created
      if (justResumedRef.current) {
        console.log('⏭️ 忽略继续指令后的response.created事件')
        return
      }
      console.log('🤖 AI开始生成回答')
      setIsAIAnswering(true)
    }

    // AI回答完毕
    if (event.type === 'response.done') {
      // 如果刚刚发送了继续指令，忽略这次response.done
      if (justResumedRef.current) {
        console.log('⏭️ 忽略继续指令后的response.done事件')
        return
      }
      console.log('🤖 AI回答完毕')
      setIsAIAnswering(false)
      // 不自动恢复播放，等待学生说"继续"
      console.log('⏸️ 视频保持暂停，等待学生说"继续"来恢复播放')
    }

    // 处理函数调用（RAG检索）
    if (event.type === 'response.function_call_arguments.done') {
      const args = JSON.parse(event.arguments)
      console.log('调用RAG检索:', args.question)

      try {
        const results = await searchKnowledge(videoId, args.question)

        // 构建上下文
        const context = results
          .map((r) => `【${r.concept}】\n${r.content}`)
          .join('\n\n')

        // 发送检索结果给AI
        clientRef.current?.sendFunctionResult(event.call_id, {
          knowledge: context,
          timestamps: results.map((r) => ({
            concept: r.concept,
            timestamp: r.timestamp,
          })),
        })
      } catch (error) {
        console.error('RAG检索失败:', error)
      }
    }

    // VAD检测（语音活动检测）- 学生开始说话
    if (event.type === 'input_audio_buffer.speech_started') {
      console.log('检测到学生开始说话，暂停视频')
      setIsTalking(true)
      wasPlayingRef.current = true
      shouldPauseRef.current = true // 标记需要保持暂停
      onPauseVideo?.() // 暂停视频
    }

    // VAD检测 - 学生停止说话
    if (event.type === 'input_audio_buffer.speech_stopped') {
      console.log('学生停止说话')
      setIsTalking(false)
      // 注意：不立即恢复视频，保持暂停状态等AI回答
      // shouldPauseRef.current 保持为 true
    }
  }

  const connect = async () => {
    try {
      const apiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY!
      const client = new RealtimeClient(apiKey, handleMessage)

      await client.connect(videoId)
      await client.configure(videoId)

      clientRef.current = client
      setIsConnected(true)

      console.log('✅ 通话连接成功！视频可以播放了')

      // 通知父组件连接成功，可以播放视频了
      onConnectionSuccess?.()
    } catch (error) {
      console.error('连接失败:', error)
      alert('连接失败，请检查网络和API密钥')
    }
  }

  const disconnect = () => {
    clientRef.current?.disconnect()
    clientRef.current = null
    setIsConnected(false)
    setTranscript([])
    setIsTalking(false)
    setIsAIAnswering(false)
  }

  // 监控：在说话期间强制保持视频暂停
  useEffect(() => {
    if (!isConnected) return

    const interval = setInterval(() => {
      // 如果学生或AI正在说话，强制保持视频暂停
      if (isTalking || isAIAnswering) {
        console.log('🔒 监控：检测到说话中，确保视频暂停')
        onPauseVideo?.()
      }
    }, 500) // 每500ms检查一次

    return () => clearInterval(interval)
  }, [isConnected, isTalking, isAIAnswering, onPauseVideo])

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect()
    }
  }, [])

  // 全屏模式渲染
  if (fullscreenMode) {
    return (
      <>
        {/* JOIN CALL 按钮 - 未连接时显示 */}
        {!isConnected && (
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-40 z-10">
            <button
              onClick={connect}
              className="group relative"
            >
              <div className="w-32 h-32 rounded-full bg-black border-4 border-white flex flex-col items-center justify-center hover:bg-gray-900 transition-all shadow-2xl">
                <svg
                  className="w-12 h-12 text-white mb-2"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
                <span className="text-white font-bold text-sm tracking-wider">
                  JOIN CALL
                </span>
              </div>
            </button>
          </div>
        )}

        {/* 通话控制条 - 连接后显示在底部 */}
        {isConnected && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/80 to-transparent p-6 z-10">
            <div className="flex items-center justify-between max-w-7xl mx-auto">
              {/* 左侧：麦克风状态指示 */}
              <div className="flex items-center space-x-4">
                {/* 麦克风图标 */}
                <div className="flex items-center space-x-2">
                  {isTalking ? (
                    <div className="flex items-center space-x-2 bg-blue-500/20 px-4 py-2 rounded-full border border-blue-500">
                      <svg className="w-6 h-6 text-blue-400 animate-pulse" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                      </svg>
                      <span className="text-blue-300 text-sm font-medium">正在听你说话...</span>
                    </div>
                  ) : isAIAnswering ? (
                    <div className="flex items-center space-x-2 bg-purple-500/20 px-4 py-2 rounded-full border border-purple-500">
                      <div className="flex space-x-1">
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{animationDelay: '150ms'}}></div>
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{animationDelay: '300ms'}}></div>
                      </div>
                      <span className="text-purple-300 text-sm font-medium">沈老师正在回答...</span>
                    </div>
                  ) : (
                    <div className="flex items-center space-x-2 bg-yellow-500/20 px-4 py-2 rounded-full border border-yellow-500">
                      <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <span className="text-yellow-300 text-sm font-medium">💬 说"继续"来继续播放 / 或提问</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 右侧：结束通话按钮 */}
              <button
                onClick={disconnect}
                className="flex items-center space-x-2 bg-red-500 hover:bg-red-600 px-6 py-3 rounded-full transition-all shadow-lg"
              >
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
                </svg>
                <span className="text-white font-semibold">END CALL</span>
              </button>
            </div>
          </div>
        )}
      </>
    )
  }

  // 原来的侧边栏模式（保留，以防需要）
  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">🎤 语音通话</h3>
        {!isConnected ? (
          <button
            onClick={connect}
            className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 font-semibold"
          >
            开始上课
          </button>
        ) : (
          <button
            onClick={disconnect}
            className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
          >
            结束通话
          </button>
        )}
      </div>

      {/* 状态指示 */}
      <div className="mb-4 text-center p-3 rounded-lg bg-gray-50">
        {!isConnected && (
          <p className="text-gray-500">
            💡 点击"开始上课"建立通话连接，然后视频开始播放
          </p>
        )}
        {isConnected && !isTalking && !isAIAnswering && (
          <p className="text-green-600">
            🎧 通话已连接，随时说话即可提问
          </p>
        )}
        {isTalking && (
          <p className="text-blue-600 animate-pulse font-semibold">
            🗣️ 正在听你说话...（视频已暂停）
          </p>
        )}
        {isAIAnswering && (
          <p className="text-purple-600 animate-pulse font-semibold">
            🤖 沈老师正在回答...
          </p>
        )}
      </div>

      {/* 对话记录 */}
      <div className="flex-1 overflow-y-auto space-y-3 bg-gray-50 rounded-lg p-3">
        {transcript.length === 0 && (
          <p className="text-center text-gray-400 py-8">
            对话记录将显示在这里
          </p>
        )}
        {transcript.map((item, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-lg ${
              item.speaker === '你'
                ? 'bg-blue-100 ml-8'
                : 'bg-green-100 mr-8'
            }`}
          >
            <div className="font-semibold text-sm mb-1">{item.speaker}</div>
            <div className="text-gray-800">{item.text}</div>
          </div>
        ))}
      </div>

      {/* 提示 */}
      {isConnected && (
        <div className="mt-3 text-xs text-gray-500 space-y-1">
          <p>💡 直接对着麦克风说话即可，系统会自动检测</p>
          <p>⏸️ 说话时视频会自动暂停</p>
          <p>▶️ AI回答完后视频会自动继续</p>
        </div>
      )}
    </div>
  )
}
