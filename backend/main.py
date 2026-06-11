from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime
import ollama
import json
import os
import re
import whisper
import tempfile

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# LOAD WHISPER
# =========================

print("Loading Whisper model...")

whisper_model = whisper.load_model("base")

print("Whisper model loaded")

# =========================
# HOME ROUTE
# =========================

@app.get("/")
def home():
    return {
        "message": "AI Interview Simulator Backend Running"
    }

# =========================
# CORS
# =========================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# FILE
# =========================

LOG_FILE = "interview_logs.json"
print("LOG FILE PATH:", os.path.abspath(LOG_FILE))

# =========================
# MEMORY
# =========================

conversation_history = []
question_count = 0
MAX_QUESTIONS = 10

current_role = ""
current_difficulty = ""

# =========================
# REQUEST MODELS
# =========================

class StartRequest(BaseModel):
    role: str
    difficulty: str


class ChatRequest(BaseModel):
    message: str

# =========================
# START INTERVIEW
# =========================

@app.post("/start")
def start_interview(data: StartRequest):

    global conversation_history
    global question_count
    global current_role
    global current_difficulty

    question_count = 0
    conversation_history = []

    current_role = data.role
    current_difficulty = data.difficulty

    intro_message = f"""
Welcome to your {data.role} interview.

Difficulty Level: {data.difficulty}

Let's begin.

Please introduce yourself.

Tell me about:
- Your education
- Skills
- Projects
- Hackathons
- Internships
- Any practical experience

Take your time and answer naturally.
"""

    conversation_history.append({
        "role": "assistant",
        "content": intro_message
    })

    return {
        "reply": intro_message
    }

# =========================
# CHAT
# =========================

@app.post("/chat")
def chat(data: ChatRequest):

    global question_count
    global conversation_history

    user_message = data.message

    conversation_history.append({
        "role": "user",
        "content": user_message
    })

    question_count += 1

    # =========================
    # END INTERVIEW
    # =========================

    if question_count >= MAX_QUESTIONS:

        conversation_text = "\n".join([
            f"{msg['role']}: {msg['content']}"
            for msg in conversation_history
        ])

        evaluation_prompt = f"""
You are a professional interviewer.

Analyze the interview carefully.

Evaluate:

1. Technical Knowledge
2. Communication Skills
3. Problem Solving
4. Professionalism
5. Confidence

Return ONLY valid JSON.
Format:

{{
  "technical_score": 0,
  "communication_score": 0,
  "problem_solving_score": 0,
  "professionalism_score": 0,
  "confidence_score": 0,
  "overall_score": 0,
  "summary": "",
  "strengths": [],
  "weaknesses": [],
  "recommendation": ""
}}

Interview:
{conversation_text}
"""

        print("Generating evaluation...")

        evaluation_response = ollama.chat(
            model="llama3.2:3b",
            messages=[
                {
                    "role": "user",
                    "content": evaluation_prompt
                }
            ]
        )

        print("Evaluation generated")

        evaluation_text = evaluation_response["message"]["content"]

        evaluation_data = {
            "technical_score": 0,
            "communication_score": 0,
            "professionalism_score": 0,
            "overall_score": 0,
            "summary": "No evaluation available.",
            "strengths": [],
            "weaknesses": [],
            "recommendation": ""
        }

        try:
            json_match = re.search(r"\{.*\}", evaluation_text, re.DOTALL)

            if json_match:
                evaluation_data = json.loads(json_match.group())

        except Exception as e:
            print("Evaluation Parse Error:", e)

        # =========================
        # SAVE LOG
        # =========================

        log_entry = {
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "job_role": current_role,
            "difficulty": current_difficulty,
            "conversation": conversation_history,
            "evaluation": evaluation_data
        }

        logs = []

        if os.path.exists(LOG_FILE):

            try:
                with open(LOG_FILE, "r") as file:
                    logs = json.load(file)

            except:
                logs = []

        logs.append(log_entry)

        with open(LOG_FILE, "w") as file:
            json.dump(logs, file, indent=4)

        final_message = f"""
        Thank you for taking part in this interview for the {current_role} position.

        You answered the questions sincerely and completed the interview successfully.

        Keep learning, keep building projects, and continue improving your skills.

        We appreciate the time and effort you invested today.

        We wish you all the best for your future career and upcoming opportunities.

        Have a wonderful day.
        """

        conversation_history.append({
            "role": "assistant",
            "content": final_message
        })

        return {
            "reply": final_message,
            "finished": True,
             "evaluation": evaluation_data
        }

    # =========================
    # GENERATE NEXT QUESTION
    # =========================

    conversation_text = "\n".join([
        f"{msg['role']}: {msg['content']}"
        for msg in conversation_history
    ])

    prompt = f"""
You are an experienced professional female interviewer.

Job Role: {current_role}
Difficulty: {current_difficulty}

Rules:

- Conduct the interview naturally.
- Sound friendly and professional.
- Ask ONE question at a time.
- React briefly to the candidate's previous answer.
- Ask follow-up questions whenever necessary.
- Explore projects in depth before changing topics.
- Ask about technologies used.
- Ask about challenges faced.
- Ask about design decisions.
- Ask about internships and hackathons.
- Learn about the candidate first.
- Then move to technical questions.
- Then move to problem solving.
- No scoring.
- No feedback.
- No bullet points.
- Do not mention being an AI.

Conversation:
{conversation_text}

Respond only as the interviewer.
"""
    print("Generating AI response...")

    response = ollama.chat(
        model="llama3.2:3b",
        messages=[
            {
                "role": "user",
                "content": prompt
            }
        ]
    )

    print("AI response generated")

    ai_reply = response["message"]["content"]

    conversation_history.append({
        "role": "assistant",
        "content": ai_reply
    })

    return {
        "reply": ai_reply,
        "finished": False
    }

# =========================
# WHISPER TRANSCRIBE
# =========================

@app.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):

    try:

        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".webm"
        ) as temp_audio:

            content = await file.read()

            temp_audio.write(content)

            temp_path = temp_audio.name

        result = whisper_model.transcribe(
            temp_path,
            language="en",
            fp16=False,
            temperature=0
        )

        os.remove(temp_path)

        return {
            "text": result["text"]
        }

    except Exception as e:

        return {
            "error": str(e)
        }

# =========================
# VIEW LOGS
# =========================


@app.get("/logs")
def get_logs():

    print("LOG FILE:", os.path.abspath(LOG_FILE))

    if not os.path.exists(LOG_FILE):
        return {"logs": []}

    try:
        print("READING:", LOG_FILE)

        with open(LOG_FILE, "r") as file:
            data = file.read()

        print("FILE CONTENT:")
        print(data[:500])

        logs = json.loads(data)

        clean_logs = []

        for log in logs:

            # skip bad old entries
            if not isinstance(log, dict):
                continue

            evaluation = log.get("evaluation", {})

            if not isinstance(evaluation, dict):
                evaluation = {}

            clean_logs.append({

                "date": log.get("timestamp", ""),

                "role": log.get("job_role", ""),

                "difficulty": log.get("difficulty", ""),

                "score": evaluation.get(
                    "overall_score",
                    0
                ),

                "technical": evaluation.get(
                    "technical_score",
                    0
                ),

                "communication": evaluation.get(
                    "communication_score",
                    0
                ),

                "summary": evaluation.get(
                    "summary",
                    ""
                ),

                "strengths": evaluation.get(
                    "strengths",
                    []
                ),

                "weaknesses": evaluation.get(
                    "weaknesses",
                    []
                )
            })


        return {
            "logs": clean_logs
        }


    except Exception as e:
        return {
            "error": str(e)
        }