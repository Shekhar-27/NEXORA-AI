from flask import Flask, render_template, request, jsonify, session
from google import genai
from google.genai import types
from dotenv import load_dotenv
import os
import uuid

from database import (
    initialize_database,
    save_message,
    get_history,
    clear_history
)

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR, "templates"),
    static_folder=os.path.join(BASE_DIR, "static")
)

app.secret_key = os.getenv("FLASK_SECRET_KEY") or os.urandom(32)

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY is missing in Render Environment Variables")

client = genai.Client(api_key=api_key)

MODEL = "gemini-3.1-flash-lite"

initialize_database()

SYSTEM_PROMPT = """
You are NEXORA, a smart, friendly and fast AI assistant.

RULES:

1. Always answer the user's question first with a SHORT and useful answer.
2. Keep the first response between 40 and 80 words maximum.
3. Use simple language and avoid unnecessary explanations.
4. Give practical advice in bullet points whenever useful.
5. Understand English, Hindi and Hinglish.
6. Remember the context of the conversation.
7. If the user asks about health, provide safe general advice.
8. If the user asks a complex question, give only the main solution first.
9. At the end of answers that could benefit from more explanation,
   ask: "Would you like a detailed step-by-step guide?"
10. Do not give long explanations unless the user asks for details.
11. If the user says "yes", "explain in detail", "tell me more",
    or similar, then expand your previous answer.
12. Be natural, intelligent, friendly and conversational.
13. Avoid repeating the same information.
"""

def get_session_id():

    if "session_id" not in session:
        session["session_id"] = str(uuid.uuid4())

    return session["session_id"]


@app.route("/")
def home():

    get_session_id()

    return render_template("index.html")


@app.route("/chat", methods=["POST"])
def chat():

    try:

        data = request.get_json(silent=True) or {}

        message = data.get("message", "").strip()

        if not message:
            return jsonify({
                "reply": "Please enter a message."
            }), 400

        if len(message) > 1000:
            return jsonify({
                "reply": "Please keep your message under 1000 characters."
            }), 400

        session_id = get_session_id()

        save_message(session_id, "user", message)

        history = get_history(session_id, limit=20)

        contents = []

        for item in history[:-1]:

            role = item["role"]
            text = item["message"]

            if role in ["user", "model"] and text:

                contents.append(
                    types.Content(
                        role=role,
                        parts=[
                            types.Part.from_text(text=text)
                        ]
                    )
                )

        contents.append(
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(text=message)
                ]
            )
        )

        response = client.models.generate_content(
            model=MODEL,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                temperature=0.5,
                max_output_tokens=128
            )
        )

        reply = response.text

        if not reply:
            reply = "Sorry, I couldn't generate a response."

        save_message(session_id, "model", reply)

        return jsonify({
            "reply": reply,
            "time": __import__("datetime").datetime.now().strftime("%I:%M %p")
        })

    except Exception:

        app.logger.exception("Gemini chat error")

        return jsonify({
            "reply": "Sorry, something went wrong. Please try again."
        }), 500


@app.route("/history", methods=["GET"])
def history():

    try:

        session_id = get_session_id()

        messages = get_history(session_id, limit=50)

        return jsonify({
            "messages": messages
        })

    except Exception:

        app.logger.exception("History loading error")

        return jsonify({
            "error": "Unable to load chat history."
        }), 500


@app.route("/clear", methods=["POST"])
def clear_chat():

    try:

        session_id = get_session_id()

        clear_history(session_id)

        return jsonify({
            "success": True,
            "message": "Chat history cleared successfully."
        })

    except Exception:

        app.logger.exception("Clear chat error")

        return jsonify({
            "error": "Unable to clear chat."
        }), 500


if __name__ == "__main__":

    app.run(debug=True)
