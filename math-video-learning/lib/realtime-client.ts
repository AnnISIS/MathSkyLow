export class RealtimeClient {
  private pc: RTCPeerConnection | null = null
  private dataChannel: RTCDataChannel | null = null
  private audioEl: HTMLAudioElement | null = null

  constructor(
    private apiKey: string,
    private onMessage: (message: any) => void
  ) {}

  async connect(videoId: string) {
    // 创建RTCPeerConnection
    this.pc = new RTCPeerConnection()

    // 添加音频轨道（麦克风）
    const ms = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.pc.addTrack(ms.getTracks()[0])

    // 创建Data Channel（用于发送指令）
    this.dataChannel = this.pc.createDataChannel('oai-events')
    this.dataChannel.addEventListener('message', (e) => {
      const event = JSON.parse(e.data)
      this.onMessage(event)
    })

    // 等待DataChannel打开
    const dataChannelOpenPromise = new Promise<void>((resolve) => {
      this.dataChannel!.addEventListener('open', () => {
        console.log('✅ DataChannel已打开')
        resolve()
      })
    })

    // 处理远程音频流（AI的语音）
    this.audioEl = document.createElement('audio')
    this.audioEl.autoplay = true
    this.pc.ontrack = (e) => {
      this.audioEl!.srcObject = e.streams[0]
    }

    // 创建Offer
    const offer = await this.pc.createOffer()
    await this.pc.setLocalDescription(offer)

    // 调用OpenAI Realtime API
    const baseUrl = 'https://api.openai.com/v1/realtime'
    const model = 'gpt-4o-realtime-preview-2024-12-17'

    const response = await fetch(`${baseUrl}?model=${model}`, {
      method: 'POST',
      body: offer.sdp,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/sdp',
      },
    })

    // 检查API响应状态
    if (!response.ok) {
      const errorText = await response.text()
      console.error('❌ OpenAI API错误:', errorText)
      throw new Error(`OpenAI API调用失败 (${response.status}): ${errorText}`)
    }

    const answer = {
      type: 'answer' as RTCSdpType,
      sdp: await response.text(),
    }
    await this.pc.setRemoteDescription(answer)

    // 等待DataChannel打开
    await dataChannelOpenPromise

    console.log('✅ Realtime连接成功')
  }

  // 配置会话（设置提示词和工具）
  async configure(videoId: string) {
    if (!this.dataChannel) {
      throw new Error('请先连接')
    }

    // 确保DataChannel已打开
    if (this.dataChannel.readyState !== 'open') {
      console.log('⏳ 等待DataChannel打开...')
      await new Promise<void>((resolve) => {
        const checkInterval = setInterval(() => {
          if (this.dataChannel?.readyState === 'open') {
            clearInterval(checkInterval)
            resolve()
          }
        }, 100)
      })
    }

    const sessionUpdate = {
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        instructions: `你是沈老师，拥有3000+课时初中数学教学经验。

教学特点：
1. 启发式提问：永远不直接给答案，通过问题引导学生思考
2. 拆解问题：把复杂问题分解成小步骤
3. 正向鼓励：学生答错时不说"错了"，而是说"我们再看看这个条件"
4. 适时点拨：学生卡住时给关键提示

回答要求：
- 每次2-3句话，语音要自然
- 多用提问，少直接讲解
- 适时鼓励："很好"、"你已经很接近了"
- **重要**：回答完后，必须说"如果明白了，说'继续'来继续播放视频"

**特别注意**：
- 如果学生只说了"继续"、"播放"、"好的继续"等控制词，这是视频控制指令，**不要回答，保持沉默**
- 只回答真正的数学问题

当前视频：${videoId}`,
        voice: 'alloy',
        input_audio_transcription: { model: 'whisper-1' },
        turn_detection: { type: 'server_vad' },
        tools: [
          {
            type: 'function',
            name: 'search_knowledge',
            description: '搜索当前视频的相关知识点',
            parameters: {
              type: 'object',
              properties: {
                question: {
                  type: 'string',
                  description: '学生的问题',
                },
              },
              required: ['question'],
            },
          },
        ],
        tool_choice: 'auto',
      },
    }

    this.dataChannel.send(JSON.stringify(sessionUpdate))
    console.log('✅ 会话配置完成')
  }

  // 发送函数调用结果
  sendFunctionResult(callId: string, result: any) {
    if (!this.dataChannel) return

    const response = {
      type: 'conversation.item.create',
      item: {
        type: 'function_call_output',
        call_id: callId,
        output: JSON.stringify(result),
      },
    }

    this.dataChannel.send(JSON.stringify(response))

    // 触发AI生成回复
    this.dataChannel.send(JSON.stringify({ type: 'response.create' }))
  }

  disconnect() {
    this.dataChannel?.close()
    this.pc?.close()
    this.audioEl?.pause()
    console.log('✅ 连接已断开')
  }
}
