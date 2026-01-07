import axios from 'axios'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const OPENAI_API_KEY = process.env.NEXT_PUBLIC_OPENAI_API_KEY

export interface SearchResult {
  content: string
  concept: string
  timestamp: number
}

export interface ChatResponse {
  answer: string
  sources: SearchResult[]
}

// 调用后端RAG检索
export const searchKnowledge = async (
  videoId: string,
  question: string
): Promise<SearchResult[]> => {
  const response = await axios.post(`${API_BASE}/api/search`, {
    video_id: videoId,
    question: question,
    k: 3
  })
  return response.data.results
}

// 调用OpenAI Whisper进行语音识别
export const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
  const formData = new FormData()
  formData.append('file', audioBlob, 'audio.webm')
  formData.append('model', 'whisper-1')
  formData.append('language', 'zh')

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
    },
    body: formData,
  })

  if (!response.ok) {
    throw new Error('语音识别失败')
  }

  const data = await response.json()
  return data.text
}

// 调用后端问答接口
export const askQuestion = async (
  videoId: string,
  question: string,
  currentTime: number
): Promise<ChatResponse> => {
  const response = await axios.post(`${API_BASE}/api/ask`, {
    video_id: videoId,
    question: question,
    current_time: currentTime,
  })
  return response.data
}
