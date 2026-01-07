import Link from 'next/link'

export default function Home() {
  const videos = [
    {
      id: '001',
      title: '二次函数基础',
      description: '掌握二次函数的定义、图像和基本性质',
      duration: 1200,
    },
  ]

  return (
    <main className="container mx-auto px-4 py-8">
      <h1 className="text-4xl font-bold mb-4">初中数学语音学习</h1>
      <p className="text-gray-600 mb-8">
        和AI老师语音对话，像1对1家教一样学习数学
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {videos.map((video) => (
          <Link
            key={video.id}
            href={`/video/${video.id}`}
            className="block p-6 bg-white rounded-lg shadow hover:shadow-lg transition"
          >
            <div className="aspect-video bg-gradient-to-br from-blue-400 to-purple-500 rounded-lg mb-4 flex items-center justify-center">
              <span className="text-white text-6xl font-bold">{video.title[0]}</span>
            </div>
            <h2 className="text-2xl font-semibold mb-2">{video.title}</h2>
            <p className="text-gray-600">{video.description}</p>
            <p className="text-sm text-gray-500 mt-2">
              时长: {Math.floor(video.duration / 60)} 分钟
            </p>
          </Link>
        ))}
      </div>
    </main>
  )
}
