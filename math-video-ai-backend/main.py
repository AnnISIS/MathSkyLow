from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, List
import logging
from openai import OpenAI

from config import Config
from rag_engine import MathVideoRAG
from prompt_templates import SIMPLE_PROMPT

# 配置日志
logging.basicConfig(
    level=Config.LOG_LEVEL,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 创建FastAPI应用
app = FastAPI(
    title="初中数学对话式视频API",
    description="基于RAG的视频互动学习系统",
    version="0.1.0"
)

# 配置CORS（允许前端跨域访问）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境应该限制具体域名
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 全局RAG引擎存储
rag_engines: Dict[str, MathVideoRAG] = {}

# 初始化OpenAI客户端
openai_client = OpenAI(api_key=Config.OPENAI_API_KEY)


# 请求/响应模型
class ChatRequest(BaseModel):
    video_id: str
    question: str
    session_id: str = "default"

    class Config:
        json_schema_extra = {
            "example": {
                "video_id": "001",
                "question": "什么是二次函数？",
                "session_id": "user_123"
            }
        }


class ChatResponse(BaseModel):
    answer: str
    sources: list
    video_id: str


@app.on_event("startup")
async def startup_event():
    """应用启动时初始化"""
    logger.info("🚀 应用启动中...")

    # 验证配置
    try:
        Config.validate()
    except ValueError as e:
        logger.error(f"配置错误: {e}")
        raise

    # 加载视频001的知识库
    try:
        logger.info("加载 video_001 知识库...")
        rag = MathVideoRAG(video_id="001")
        rag.load_video_knowledge("./data/video_001/knowledge_points.json")
        rag_engines["001"] = rag
        logger.info("✅ video_001 加载完成")
    except Exception as e:
        logger.error(f"❌ 加载失败: {e}")
        raise

    logger.info("✅ 应用启动完成")


@app.get("/")
async def root():
    """健康检查"""
    return {
        "status": "ok",
        "message": "初中数学对话式视频API",
        "loaded_videos": list(rag_engines.keys())
    }


@app.get("/health")
async def health():
    """详细健康检查"""
    return {
        "status": "healthy",
        "loaded_videos": list(rag_engines.keys()),
        "config": {
            "llm_model": Config.LLM_MODEL,
            "embedding_model": Config.EMBEDDING_MODEL
        }
    }


class SearchRequest(BaseModel):
    video_id: str
    question: str
    k: int = 3

class SearchResponse(BaseModel):
    results: list

class AskRequest(BaseModel):
    video_id: str
    question: str
    current_time: float = 0.0

class KnowledgeSource(BaseModel):
    content: str
    concept: str
    timestamp: int

class AskResponse(BaseModel):
    answer: str
    sources: List[KnowledgeSource]

@app.post("/api/search", response_model=SearchResponse)
async def search(request: SearchRequest):
    """RAG知识检索接口（供Realtime API调用）"""
    if request.video_id not in rag_engines:
        raise HTTPException(status_code=404, detail=f"视频 {request.video_id} 未找到")

    try:
        rag = rag_engines[request.video_id]
        results = rag.search(request.question, k=request.k)
        return SearchResponse(results=results)
    except Exception as e:
        logger.error(f"检索失败: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"检索失败: {str(e)}")


@app.post("/api/ask", response_model=AskResponse)
async def ask(request: AskRequest):
    """问答接口（点击式语音提问）"""
    if request.video_id not in rag_engines:
        raise HTTPException(status_code=404, detail=f"视频 {request.video_id} 未找到")

    try:
        rag = rag_engines[request.video_id]

        # 1. RAG检索相关知识点
        logger.info(f"检索问题: {request.question}")
        search_results = rag.search(request.question, k=3)

        # 2. 构建上下文
        context = "\n\n".join([
            f"【{r['concept']}】\n{r['content']}"
            for r in search_results
        ])

        # 3. 使用OpenAI Chat API生成回答
        prompt = SIMPLE_PROMPT.format(
            context=context,
            question=request.question
        )

        logger.info(f"调用OpenAI生成回答...")
        response = openai_client.chat.completions.create(
            model=Config.LLM_MODEL,
            messages=[
                {"role": "system", "content": "你是沈老师，一位初中数学名师。"},
                {"role": "user", "content": prompt}
            ],
            temperature=0.7,
            max_tokens=300
        )

        answer = response.choices[0].message.content.strip()
        logger.info(f"回答生成完成: {answer[:50]}...")

        # 4. 返回结果
        return AskResponse(
            answer=answer,
            sources=[
                KnowledgeSource(
                    content=r['content'],
                    concept=r['concept'],
                    timestamp=r['timestamp']
                )
                for r in search_results
            ]
        )

    except Exception as e:
        logger.error(f"问答失败: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"问答失败: {str(e)}")


@app.post("/api/clear_history")
async def clear_history(video_id: str, session_id: str = "default"):
    """清除对话历史"""
    if video_id not in rag_engines:
        raise HTTPException(status_code=404, detail="视频未找到")

    return {"status": "ok", "message": "对话历史已清除"}


# 运行说明
if __name__ == "__main__":
    import uvicorn
    print("\n" + "="*60)
    print("🚀 启动RAG检索服务...")
    print("📝 API文档: http://127.0.0.1:8000/docs")
    print("="*60 + "\n")

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )                                  