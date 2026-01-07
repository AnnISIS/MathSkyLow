'use client'

export default function TestPage() {
  const testRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      alert('✅ 麦克风权限获取成功！')
      stream.getTracks().forEach(track => track.stop())
    } catch (err) {
      alert('❌ 麦克风权限被拒绝: ' + err)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-2xl mx-auto bg-white rounded-lg shadow p-6">
        <h1 className="text-2xl font-bold mb-4">功能测试页面</h1>

        <div className="space-y-4">
          <button
            onClick={testRecording}
            className="w-full px-6 py-4 bg-blue-500 text-white rounded-lg font-semibold hover:bg-blue-600"
          >
            测试麦克风权限
          </button>

          <div className="p-4 bg-gray-50 rounded">
            <h2 className="font-semibold mb-2">检查清单：</h2>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li>你能看到这个页面吗？ ✓</li>
              <li>你能看到上面的蓝色按钮吗？</li>
              <li>点击按钮后，浏览器是否请求麦克风权限？</li>
            </ul>
          </div>

          <div className="p-4 bg-blue-50 rounded">
            <p className="text-sm">
              <strong>访问主页面：</strong><br />
              <a href="/video/001" className="text-blue-600 underline">
                /video/001
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
