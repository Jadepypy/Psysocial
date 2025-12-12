import { usePlayer, useStage } from "@empirica/core/player/classic/react";
import React, { useState, useEffect } from "react";
import { Button } from "../components/Button";

// --- CONFIG DATA ---
const quizQuestions = [
  { id: 1, title: "Test Question 1 of 6", prompt: "Explain how the Doppler Effect works." },
  { id: 2, title: "Test Question 2 of 6", prompt: "What would cause the change in pitch (the Doppler shift) to become more extreme?" },
  { id: 3, title: "Test Question 3 of 6", prompt: "Would the Doppler Effect occur if the source was stationary and the observer was moving? Why or why not?" },
  { id: 4, title: "Test Question 4 of 6", prompt: "What would happen to the Doppler Effect if the observer was moving at the same speed and in the same direction as the source? Explain your answer." },
  { id: 5, title: "Test Question 5 of 6", prompt: "How would an observer experience sound if the speed of the source were traveling faster than the speed of sound?" },
  { id: 6, title: "Test Question 6 of 6", prompt: "What would happen to the Doppler Effect if the source and observer were both moving towards each other on a parallel path, at a constant speed? Explain your answer." },
];

const ratingQuestions = [
  "I felt the subject matter was difficult.",
  "I enjoyed learning about the Doppler Effect.",
  "I would like to learn this way in the future.",
  "I feel like I have a good understanding of how the Doppler Effect works.",
  "After this lesson, I would be interested in learning more about the Doppler Effect.",
  "I found the lesson about the Doppler Effect to be useful to me.",
  "I felt stressed while I was learning about the Doppler Effect.",
];

export function Quiz() {
  const player = usePlayer();
  const stage = useStage();

  // --- STATE MANAGEMENT ---
  // View Modes: 'quiz' -> 'transition' -> 'survey' -> 'submitted'
  const [viewMode, setViewMode] = useState("quiz");

  // Quiz State
  const [currentQuestion, setCurrentQuestion] = useState(1);
  const [answers, setAnswers] = useState({});
  const [questionStartTimes, setQuestionStartTimes] = useState({});
  const [questionEndTimes, setQuestionEndTimes] = useState({});

  // Survey State
  const [ratings, setRatings] = useState({});
  const [mentalEffort, setMentalEffort] = useState("");
  const [comments, setComments] = useState("");

  // --- QUIZ LOGIC ---
  useEffect(() => {
    if (viewMode === "quiz" && !questionStartTimes[currentQuestion]) {
      setQuestionStartTimes((prev) => ({ ...prev, [currentQuestion]: Date.now() }));
    }
  }, [currentQuestion, questionStartTimes, viewMode]);

  const handleAnswerChange = (questionId, value) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleNextQuestion = () => {
    const endTime = Date.now();
    const startTime = questionStartTimes[currentQuestion] || endTime;
    const timeSpent = endTime - startTime;

    setQuestionEndTimes((prev) => ({ ...prev, [currentQuestion]: endTime }));

    // Save progress safely
    player.stage.set(`quizQ${currentQuestion}Answer`, answers[currentQuestion] || "");
    player.stage.set(`quizQ${currentQuestion}TimeSpent`, timeSpent);

    if (currentQuestion === quizQuestions.length) {
      // Done with questions -> Show Transition
      setViewMode("transition");
    } else {
      setCurrentQuestion(currentQuestion + 1);
    }
  };

  // --- TRANSITION LOGIC ---
  const handleStartSurvey = () => {
    // 1. Save all final Quiz Data to Player (Persistent)
    const quizData = { answers: {}, timings: {} };
    quizQuestions.forEach((q) => {
      quizData.answers[q.id] = answers[q.id] || "";
      const s = questionStartTimes[q.id] || Date.now();
      const e = questionEndTimes[q.id] || Date.now();
      quizData.timings[q.id] = { startTime: s, endTime: e, timeSpent: e - s };
    });

    player.set("quizAnswers", quizData.answers);
    player.set("quizTimings", quizData.timings);
    player.set("quizCompleted", true);

    // 2. Switch to Survey View (DO NOT SUBMIT STAGE YET)
    setViewMode("survey");
  };

  // --- SURVEY LOGIC ---
  const handleSurveySubmit = (e) => {
    e.preventDefault();

    // Validation
    const allRated = ratingQuestions.every((_, index) => ratings[index] !== undefined);
    if (!allRated) {
      alert("Please provide a rating for all statements in Part 1.");
      return;
    }
    if (!mentalEffort) {
      alert("Please provide a mental effort rating in Part 2.");
      return;
    }

    // Prepare Data
    const surveyData = {
      part1_ratings: ratings,
      part2_mentalEffort: parseInt(mentalEffort, 10),
      part3_comments: comments || "None",
    };

    // Save Survey Data to Player (Persistent)
    player.set("exitSurvey", surveyData);
    player.set("exitSurveyCompleted", true);

    // 3. FINAL STAGE SUBMISSION
    // This is the ONLY place we tell the server "We are done"
    setViewMode("submitted");
    player.stage.set("submit", true);
  };


  // --- RENDERERS ---

  // 1. DONE SCREEN
  if (viewMode === "submitted") {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="max-w-4xl mx-auto p-8">
          <div className="bg-green-50 border border-green-200 rounded-lg p-6">
            <h2 className="text-xl font-semibold text-green-800 mb-2">Session Complete</h2>
            <p className="text-green-700">Thank you! Your responses have been recorded.</p>
          </div>
        </div>
      </div>
    );
  }

  // 2. TRANSITION SCREEN
  if (viewMode === "transition") {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="max-w-4xl mx-auto p-8">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-8 text-center">
            <h2 className="text-2xl font-bold text-blue-800 mb-4">*** TESTING SESSION COMPLETE ***</h2>
            <p className="text-lg text-blue-700 mb-6">The comprehension test is finished.</p>
            <p className="text-lg text-blue-700 mb-8">We will now collect your feedback regarding the experiment.</p>
            <Button handleClick={handleStartSurvey}>Continue to Survey</Button>
          </div>
        </div>
      </div>
    );
  }

  // 3. SURVEY SCREEN (Embedded)
  if (viewMode === "survey") {
    return (
      <div className="h-full w-full overflow-y-auto p-8 pb-20">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-8">Feedback Survey</h2>
          <form onSubmit={handleSurveySubmit} className="space-y-8">

            {/* Part 1: Ratings */}
            <div className="space-y-4">
               <h3 className="font-medium text-gray-900">Part 1: Please rate the following statements (1=Disagree, 7=Agree)</h3>
               {ratingQuestions.map((q, idx) => (
                 <div key={idx} className="bg-white p-4 rounded border border-gray-200">
                   <p className="text-sm text-gray-700 mb-2">{idx + 1}. {q}</p>
                   <div className="flex gap-4 flex-wrap">
                     {[1,2,3,4,5,6,7].map(val => (
                       <label key={val} className="flex items-center space-x-1 cursor-pointer">
                         <input
                           type="radio"
                           name={`q${idx}`}
                           checked={ratings[idx] === val}
                           onChange={() => setRatings(prev => ({...prev, [idx]: val}))}
                           className="text-blue-600"
                         />
                         <span className="text-sm">{val}</span>
                       </label>
                     ))}
                   </div>
                 </div>
               ))}
            </div>

            {/* Part 2: Mental Effort */}
            <div className="bg-white p-4 rounded border border-gray-200">
              <h3 className="font-medium text-gray-900 mb-2">Part 2: Mental Effort (1=Low, 7=High)</h3>
              <p className="text-sm text-gray-500 mb-3">How much mental effort did you invest while learning?</p>
              <div className="flex gap-4">
                 {[1,2,3,4,5,6,7].map(val => (
                   <label key={val} className="flex items-center space-x-1 cursor-pointer">
                     <input
                       type="radio"
                       name="effort"
                       value={val}
                       checked={mentalEffort === val.toString()}
                       onChange={(e) => setMentalEffort(e.target.value)}
                       className="text-blue-600"
                     />
                     <span className="text-sm">{val}</span>
                   </label>
                 ))}
              </div>
            </div>

            {/* Part 3: Comments */}
            <div className="space-y-2">
              <h3 className="font-medium text-gray-900">Part 3: Additional Comments</h3>
              <textarea
                className="w-full border border-gray-300 rounded p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                rows={4}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Type your comments here..."
              />
            </div>

            <div className="flex justify-end pt-4">
              <Button type="submit">Submit Experiment</Button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // 4. QUIZ SCREEN (Default)
  const currentQ = quizQuestions[currentQuestion - 1];
  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-8 pb-16">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">{currentQ.title}</h2>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Question: <strong>{currentQ.prompt}</strong>
            </label>
            <textarea
              value={answers[currentQuestion] || ""}
              onChange={(e) => handleAnswerChange(currentQuestion, e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm sm:text-sm"
              rows={8}
              placeholder="Type your answer here..."
            />
          </div>

          <div className="flex justify-end mt-6">
            <button
              type="button"
              onClick={handleNextQuestion}
              disabled={!answers[currentQuestion] || answers[currentQuestion].trim() === ""}
              className={`inline-flex items-center px-4 py-2 border text-sm font-medium rounded-md text-white bg-empirica-600 hover:bg-empirica-700 ${
                (!answers[currentQuestion] || answers[currentQuestion].trim() === "") ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              {currentQuestion === quizQuestions.length ? "Finish Quiz" : "Next Question"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}