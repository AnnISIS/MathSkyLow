import json
from typing import List
from langchain.schema import Document

class VideoKnowledgeProcessor:
    def __init__(self, knowledge_file: str):
        self.knowledge_file = knowledge_file
        self.data = None

    def load(self):
        try:
            with open(self.knowledge_file, 'r', encoding='utf-8') as f:
                self.data = json.load(f)
            print(f"✅ 成功加载: {self.knowledge_file}")
            return self
        except FileNotFoundError:
            raise FileNotFoundError(f"❌ 找不到文件: {self.knowledge_file}")
        except json.JSONDecodeError as e:
            raise ValueError(f"❌ JSON格式错误: {e}")

    def process_to_documents(self) -> List[Document]:
        if not self.data:
            raise ValueError("❌ 请先调用 load()")

        documents = []

        for kp in self.data.get('knowledge_points', []):
            content = f"【{kp['concept']}】\n{kp['content']}\n"

            if 'common_mistakes' in kp and kp['common_mistakes']:
                content += f"\n常见错误：\n"
                for mistake in kp['common_mistakes']:
                    content += f"- {mistake}\n"

            if 'teaching_tips' in kp and kp['teaching_tips']:
                content += f"\n教学建议：{kp['teaching_tips']}\n"

            doc = Document(
                page_content=content,
                metadata={
                    'video_id': self.data.get('video_id'),
                    'concept': kp['concept'],
                    'timestamp': kp.get('timestamp', 0),
                    'type': 'knowledge_point'
                }
            )
            documents.append(doc)

        for ex in self.data.get('examples', []):
            content = f"【例题】{ex['problem']}\n\n解题步骤：\n"
            for i, step in enumerate(ex.get('solution_steps', []), 1):
                content += f"{i}. {step}\n"

            doc = Document(
                page_content=content,
                metadata={
                    'video_id': self.data.get('video_id'),
                    'timestamp': ex.get('timestamp', 0),
                    'type': 'example'
                }
            )
            documents.append(doc)

        print(f"✅ 处理完成：{len(documents)} 个文档")
        return documents

if __name__ == "__main__":
    processor = VideoKnowledgeProcessor("./data/video_001/knowledge_points.json")
    processor.load()
    docs = processor.process_to_documents()
    print(f"\n第一个文档:\n{docs[0].page_content}")
