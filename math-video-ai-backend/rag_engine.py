import os
from typing import Dict, List
from langchain_openai import OpenAIEmbeddings
from langchain_community.vectorstores import Chroma

from config import Config
from video_processor import VideoKnowledgeProcessor

class MathVideoRAG:
    def __init__(self, video_id: str):
        self.video_id = video_id
        self.vectorstore = None

        # 通过环境变量设置API Key，避免proxies参数冲突
        import os
        os.environ["OPENAI_API_KEY"] = Config.OPENAI_API_KEY

        self.embeddings = OpenAIEmbeddings(
            model=Config.EMBEDDING_MODEL
        )

        print(f"✅ RAG引擎初始化 (video_id: {video_id})")

    def load_video_knowledge(self, knowledge_file: str):
        print(f"\n🔄 加载知识库...")

        processor = VideoKnowledgeProcessor(knowledge_file)
        processor.load()
        documents = processor.process_to_documents()

        persist_directory = f"{Config.CHROMA_PERSIST_DIR}/{self.video_id}"

        if os.path.exists(persist_directory) and os.listdir(persist_directory):
            print(f"✅ 加载已有向量数据库...")
            self.vectorstore = Chroma(
                persist_directory=persist_directory,
                embedding_function=self.embeddings
            )
        else:
            print(f"🔄 创建新向量数据库...")
            self.vectorstore = Chroma.from_documents(
                documents=documents,
                embedding=self.embeddings,
                persist_directory=persist_directory
            )
            self.vectorstore.persist()
            print(f"✅ 向量数据库创建完成")

        print(f"✅ 知识库加载完成：{len(documents)} 个文档")
        return self

    def search(self, question: str, k: int = 3) -> List[Dict]:
        """检索相关知识点（供Realtime API调用）"""
        if not self.vectorstore:
            raise ValueError("❌ 请先加载知识库")

        docs = self.vectorstore.similarity_search(question, k=k)

        results = []
        for doc in docs:
            results.append({
                "content": doc.page_content,
                "concept": doc.metadata.get("concept", ""),
                "timestamp": doc.metadata.get("timestamp", 0)
            })

        return results

if __name__ == "__main__":
    Config.validate()

    rag = MathVideoRAG(video_id="001")
    rag.load_video_knowledge("./data/video_001/knowledge_points.json")

    results = rag.search("什么是二次函数？")
    print(f"\n检索结果：")
    for r in results:
        print(f"- {r['concept']}: {r['content'][:50]}...")
