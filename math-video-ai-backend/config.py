import os
from dotenv import load_dotenv

# 加载.env文件
load_dotenv()

class Config:
    # 优先使用环境变量，如果没有则使用默认值
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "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")
    OPENAI_API_BASE = os.getenv("OPENAI_API_BASE", "https://api.openai.com/v1")
    LLM_MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")
    EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
    CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "./chroma_db")
    DEBUG = os.getenv("DEBUG", "True").lower() == "true"
    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")

    @classmethod
    def validate(cls):
        if not cls.OPENAI_API_KEY or "你的新key" in cls.OPENAI_API_KEY:
            raise ValueError("请设置环境变量 OPENAI_API_KEY 或修改 config.py")
        print("✅ 配置成功")
        print(f"   模型: {cls.LLM_MODEL}")

if __name__ == "__main__":
    Config.validate()
