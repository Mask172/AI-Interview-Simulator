import * as faceapi from "face-api.js";
import { useState, useEffect, useRef } from "react";
import "./App.css";
import Admin from "./Admin";

function App() {

  const [adminMode,setAdminMode] = useState(false);
  
  const [role, setRole] = useState("Software Engineer");
  const [difficulty, setDifficulty] = useState("Beginner");

  const [messages, setMessages] = useState([]);
  const [started, setStarted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);

  const [answer, setAnswer] = useState("");

  const [editing, setEditing] = useState(false);

  const [evaluation, setEvaluation] =
  useState(null);

  const [conversationLog, setConversationLog] =
  useState([]);

  const [faceDetected, setFaceDetected] =
  useState(true);

  const [lookingAway, setLookingAway] =
  useState(false);

  const [confidenceScore, setConfidenceScore] =
  useState(100);

  const videoRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
  const handleKeyDown = (e) => {
    if (
      e.ctrlKey &&
      e.shiftKey &&
      e.key.toLowerCase() === "a"
    ) {

      const password =
        prompt("Enter Admin Password");

      if (password === "Admin@123") {
        setAdminMode(true);
      } else {
        alert("Wrong Password");
      }

    }
  };

  window.addEventListener(
    "keydown",
    handleKeyDown
  );

  return () =>
    window.removeEventListener(
      "keydown",
      handleKeyDown
    );
}, []);
  // =========================
  // CAMERA
  // =========================

  useEffect(() => {
    startCamera();
  }, []);

  useEffect(() => {
  loadFaceModels();
  }, []);

  const startCamera = async () => {
    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error(error);
    }
  };

  const loadFaceModels = async () => {
  try {

    await faceapi.nets.tinyFaceDetector.loadFromUri(
      "/models"
    );

    await faceapi.nets.faceLandmark68Net.loadFromUri(
      "/models"
    );

    console.log("Face Models Loaded");

    startFaceTracking();

  } catch (err) {

    console.error(err);

  }
};

const startFaceTracking = () => {

  setInterval(async () => {

    if (!videoRef.current)
      return;

    const detection =
      await faceapi
        .detectSingleFace(
          videoRef.current,
          new faceapi.TinyFaceDetectorOptions()
        )
        .withFaceLandmarks();

    if (!detection) {

      setFaceDetected(false);

      setConfidenceScore(prev =>
        Math.max(prev - 1, 0)
      );

      return;
    }

    setFaceDetected(true);

    const nose =
      detection.landmarks.getNose()[3];

    const faceBox =
      detection.detection.box;

    const centerX =
      faceBox.x +
      faceBox.width / 2;

    const diff =
      Math.abs(
        nose.x - centerX
      );

    if (diff > 25) {

      setLookingAway(true);

      setConfidenceScore(prev =>
        Math.max(prev - 1, 0)
      );

    } else {

      setLookingAway(false);

      setConfidenceScore(prev =>
        Math.min(prev + 1, 100)
      );

    }

  }, 1000);
};

  // =========================
  // AI VOICE
  // =========================

  const speakText = (text) => {

  window.speechSynthesis.cancel();

  const speech =
    new SpeechSynthesisUtterance(text);

  const voices =
    window.speechSynthesis.getVoices();

  const ariaVoice =
    voices.find(
      (voice) =>
        voice.name.includes("Aria")
    );

  if (ariaVoice) {
    speech.voice = ariaVoice;
  }

  speech.rate = 0.95;
  speech.pitch = 1.05;
  speech.volume = 1;

  window.speechSynthesis.speak(speech);
};

  // =========================
  // START INTERVIEW
  // =========================

  const startInterview = async () => {
    try {
      const response = await fetch(
        "http://127.0.0.1:8000/start",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            role,
            difficulty,
          }),
        }
      );

      const data =
        await response.json();

      setMessages([
        {
          sender: "AI",
          text: data.reply,
        },
      ]);

      setStarted(true);

      speakText(data.reply);

    } catch (error) {
      console.error(error);

      alert(
        "Failed to start interview."
      );
    }
  };

  // =========================
  // START RECORDING
  // =========================

  const startRecording = async () => {
    try {

      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
        });

      audioChunksRef.current = [];

      const mediaRecorder =
        new MediaRecorder(stream);

      mediaRecorderRef.current =
        mediaRecorder;

      mediaRecorder.ondataavailable =
        (event) => {
          audioChunksRef.current.push(
            event.data
          );
        };

      mediaRecorder.start();

      setRecording(true);

      console.log(
        "Recording Started"
      );

    } catch (error) {
      console.error(error);
    }
  };

  // =========================
  // STOP RECORDING
  // =========================

  const stopRecording = async () => {

    if (!mediaRecorderRef.current)
      return;

    mediaRecorderRef.current.onstop =
      async () => {

        const audioBlob =
          new Blob(
            audioChunksRef.current,
            {
              type: "audio/webm",
            }
          );

        const formData =
          new FormData();

        formData.append(
          "file",
          audioBlob,
          "speech.webm"
        );

        try {

          const response =
            await fetch(
              "http://127.0.0.1:8000/transcribe",
              {
                method: "POST",
                body: formData,
              }
            );

          const data =
            await response.json();

          console.log(data);

          if (data.text) {

            setAnswer(
              data.text.trim()
            );

          }

        } catch (error) {

          console.error(error);

          alert(
            "Failed to transcribe audio."
          );
        }

      };

    mediaRecorderRef.current.stop();

    setRecording(false);

    console.log(
      "Recording Stopped"
    );
  };

  // =========================
  // SEND ANSWER
  // =========================

  const sendAnswer = async () => {

    if (!answer.trim())
      return;

    if (loading)
      return;

    setLoading(true);

    const currentAnswer =
      answer;

    setConversationLog((prev) => [
  ...prev,
  {
    sender: "You",
    text: currentAnswer,
  },
]);

    setMessages((prev) => [
      ...prev,
      {
        sender: "You",
        text: currentAnswer,
      },
    ]);

    setAnswer("");

    try {

      const response =
        await fetch(
          "http://127.0.0.1:8000/chat",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              message:
                currentAnswer,
            }),
          }
        );

      const data =
        await response.json();

      setMessages((prev) => [
  ...prev,
  {
    sender: "AI",
    text: data.reply,
  },
]);

setConversationLog((prev) => [
  ...prev,
  {
    sender: "AI",
    text: data.reply,
  },
]);

if (data.finished) {

  setStarted(false);

  setAnswer("");

  speakText(data.reply);

}else {

  speakText(data.reply);

}

    } catch (error) {

      console.error(error);

      alert(
        "Failed to get AI response."
      );
    }

    setLoading(false);
  };

  // =========================
  // UI
  // =========================

  return (
  <div className="container">

    
    {adminMode ? (

     <div>

    <button
      onClick={() => setAdminMode(false)}
      style={{
        marginBottom: "20px",
      }}
    >
      ⬅ Back
    </button>

    <Admin />

  </div>

  ) : (

  

      <div>

        <h1>
          AI Interview Simulator
        </h1>

        <h3>
          Confidence Score: {confidenceScore}%
        </h3>


        <p>
          Face:
          {faceDetected
            ? " ✅ Detected"
            : " ❌ Not Detected"}
        </p>


        <p>
          Eye Contact:
          {lookingAway
            ? " ❌ Looking Away"
            : " ✅ Good"}
        </p>



        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          width="450"
          style={{
            borderRadius:"12px",
            marginBottom:"20px"
          }}
        />



        {!started && (

          <>

            <select
              value={role}
              onChange={(e)=>
                setRole(e.target.value)
              }
            >

              <option>
                Software Engineer
              </option>

              <option>
                Frontend Developer
              </option>

              <option>
                Backend Developer
              </option>

              <option>
                Data Scientist
              </option>

              <option>
                AI Engineer
              </option>

            </select>


            <br/>
            <br/>


            <select
  value={difficulty}
  onChange={(e) =>
    setDifficulty(e.target.value)
  }
>
  <option>Beginner</option>
  <option>Intermediate</option>
  <option>Advanced</option>
</select>

<br />
<br />

<button onClick={startInterview}>
  Start Interview
</button>

</>
)}

<div
  className="chat-box"
  style={{
    marginTop: "20px",
  }}
>
  {messages.map((msg, index) => (
    <div
      key={index}
      style={{
        marginBottom: "10px",
      }}
    >
      <b>{msg.sender}:</b> {msg.text}
    </div>
  ))}
</div>

{started && (
  <div
    style={{
      marginTop: "20px",
    }}
  >
    {!recording ? (
      <button onClick={startRecording}>
        🎤 Start Recording
      </button>
    ) : (
      <button onClick={stopRecording}>
        ⏹ Stop Recording
      </button>
    )}

    <br />
    <br />

    <button
      onClick={() =>
        setEditing(!editing)
  }
>
    {editing
    ? "🔒 Lock Transcript"
    : "✏ Edit Transcript"}
    </button>

<br />
<br />

<textarea
  rows="6"
  cols="70"
  value={answer}
  readOnly={!editing}
  placeholder="Your transcript will appear here..."
  onChange={(e) =>
    setAnswer(e.target.value)
  }
/>
    <br />
<br />

<button
  onClick={() => setAnswer("")}
>
  🗑 Delete Transcript
    </button>

    <br />
    <br />

    <button
      onClick={sendAnswer}
      disabled={loading}
    >
      {loading
        ? "Thinking..."
        : "📤 Send Answer"}
    </button>

    <br />
    <br />

    <button
      onClick={() => {
        const blob = new Blob(
          [
            JSON.stringify(
              conversationLog,
              null,
              2
            ),
          ],
          {
            type: "application/json",
          }
        );

        const url =
          URL.createObjectURL(blob);

        const a =
          document.createElement("a");

        a.href = url;
        a.download =
          "interview_log.json";

        a.click();
      }}
    >
      📥 Download Interview Log
    </button>
  </div>
)}

</div>

)}

</div>
);
}

export default App;