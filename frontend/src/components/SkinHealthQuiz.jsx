import { useState } from "react";
import { QUIZ_QUESTIONS } from "../utils/learnData.js";

export default function SkinHealthQuiz({ onBrowseGuides, embedded = false, onClose }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [userAnswers, setUserAnswers] = useState([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const currentQ = QUIZ_QUESTIONS[currentIdx];
  const progressPercent = Math.round(((currentIdx + (isCompleted ? 1 : 0)) / QUIZ_QUESTIONS.length) * 100);

  function handleSelectOption(optionIdx) {
    if (isAnswered) return;
    setSelectedOptionIdx(optionIdx);
    setIsAnswered(true);

    const isCorrect = currentQ.options[optionIdx].isCorrect;
    if (isCorrect) {
      setScore((prev) => prev + 1);
    }

    setUserAnswers((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        question: currentQ.question,
        topic: currentQ.topic,
        selectedIdx: optionIdx,
        isCorrect,
        chosenText: currentQ.options[optionIdx].text,
        rationale: currentQ.options[optionIdx].rationale,
      },
    ]);
  }

  function handleNext() {
    if (currentIdx + 1 < QUIZ_QUESTIONS.length) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOptionIdx(null);
      setIsAnswered(false);
    } else {
      setIsCompleted(true);
    }
  }

  function handleRestart() {
    setCurrentIdx(0);
    setSelectedOptionIdx(null);
    setIsAnswered(false);
    setScore(0);
    setUserAnswers([]);
    setIsCompleted(false);
    setShowReview(false);
  }

  // Final score evaluation
  const percentage = Math.round((score / QUIZ_QUESTIONS.length) * 100);
  let feedbackBadge = "Learning in Progress";
  let feedbackTitle = "Keep Learning!";
  let feedbackDesc = "Review the educational guides above and retake the quiz to strengthen your skin cancer awareness.";

  if (percentage === 100) {
    feedbackBadge = "Skin Health Champion";
    feedbackTitle = "Perfect Score!";
    feedbackDesc = "You demonstrated flawless awareness of ABCDE signs, sunscreen defense, and responsible clinical triage.";
  } else if (percentage >= 80) {
    feedbackBadge = "Dermatological Scholar";
    feedbackTitle = "Outstanding Job!";
    feedbackDesc = "You have an excellent grasp of skin self-examinations and preventative habits.";
  } else if (percentage >= 60) {
    feedbackBadge = "Knowledge Seeker";
    feedbackTitle = "Good Effort!";
    feedbackDesc = "You understand the fundamentals well. Revisit the photo capture and ABCDE guides to boost your score.";
  }

  return (
    <div className={`quiz-card-wrapper ${embedded ? "embedded" : ""}`} id="skin-health-quiz">
      {/* Quiz Header - Only show if not embedded */}
      {!embedded ? (
        <div className="quiz-card-header">
          <div className="quiz-header-badge">Interactive Skin Health Quiz</div>
          <h2 className="quiz-heading">Test Your Skin Health Knowledge</h2>
          <p className="quiz-subheading">
            Reinforce key principles from the ABCDE guidelines, sun protection rules, and AI screening tips.
          </p>
        </div>
      ) : onClose ? (
        <div className="quiz-embedded-top-bar">
          <span className="quiz-header-badge">Live Educational Quiz</span>
          <button
            type="button"
            className="quiz-close-btn"
            onClick={onClose}
            aria-label="Close Quiz"
          >
            Close ✕
          </button>
        </div>
      ) : null}

      {!isCompleted ? (
        <div className="quiz-active-card">
          {/* Progress Tracker */}
          <div className="quiz-progress-track">
            <div className="quiz-progress-label">
              <span>
                Question <strong>{currentIdx + 1}</strong> of {QUIZ_QUESTIONS.length}
              </span>
              <span className="quiz-topic-tag">{currentQ.topic}</span>
              <span className="quiz-percent-val">{progressPercent}% Completed</span>
            </div>
            <div className="quiz-progress-bar-bg">
              <div
                className="quiz-progress-bar-fill"
                style={{ width: `${((currentIdx + 1) / QUIZ_QUESTIONS.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Question Text */}
          <div className="quiz-question-box">
            <h3 className="quiz-question-text">{currentQ.question}</h3>
          </div>

          {/* Options List */}
          <div className="quiz-options-grid">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOptionIdx === idx;
              let optionClass = "quiz-option-btn";
              if (isAnswered) {
                if (opt.isCorrect) {
                  optionClass += " correct";
                } else if (isSelected) {
                  optionClass += " incorrect";
                } else {
                  optionClass += " disabled";
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  className={optionClass}
                  onClick={() => handleSelectOption(idx)}
                  disabled={isAnswered}
                >
                  <div className="option-marker">
                    {String.fromCharCode(65 + idx)}
                  </div>
                  <div className="option-content">
                    <span className="option-text">{opt.text}</span>
                    {isAnswered && (opt.isCorrect || isSelected) && (
                      <span className="option-indicator">
                        {opt.isCorrect ? "✓ Correct" : "✕ Incorrect"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Immediate Feedback Box after Answer */}
          {isAnswered && (
            <div className={`quiz-feedback-box ${currentQ.options[selectedOptionIdx].isCorrect ? "positive" : "informative"}`}>
              <div className="feedback-head">
                <span>{currentQ.options[selectedOptionIdx].isCorrect ? "Correct!" : "Clinical Explanation:"}</span>
              </div>
              <p className="feedback-text">{currentQ.options[selectedOptionIdx].rationale}</p>

              <div className="feedback-action-row">
                <button type="button" className="btn btn-primary" onClick={handleNext}>
                  {currentIdx + 1 < QUIZ_QUESTIONS.length ? "Next Question" : "View Final Results"}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Completion Results Screen */
        <div className="quiz-results-card">
          <div className="quiz-results-header">
            <div className="quiz-score-circle">
              <span className="score-number">{score}</span>
              <span className="score-total">/ {QUIZ_QUESTIONS.length}</span>
            </div>

            <div className="quiz-results-details">
              <span className="badge quiz-eval-badge">{feedbackBadge}</span>
              <h3 className="results-title">{feedbackTitle}</h3>
              <p className="results-desc">{feedbackDesc}</p>
              <div className="results-accuracy">
                Accuracy: <strong>{percentage}%</strong> • {score} of {QUIZ_QUESTIONS.length} correct
              </div>
            </div>
          </div>

          {/* Learning Progress Meter */}
          <div className="learning-progress-section">
            <div className="progress-meter-label">
              <span>Skin Health Education Mastery</span>
              <span>{percentage}%</span>
            </div>
            <div className="progress-meter-track">
              <div
                className="progress-meter-fill"
                style={{
                  width: `${percentage}%`,
                  background: percentage >= 80 ? "var(--success)" : percentage >= 60 ? "var(--warning)" : "var(--primary)",
                }}
              />
            </div>
          </div>

          {/* Action Row */}
          <div className="quiz-results-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowReview((prev) => !prev)}
            >
              {showReview ? "Hide Question Review" : "Review All Answers"}
            </button>

            <button type="button" className="btn btn-primary" onClick={handleRestart}>
              Retake Quiz
            </button>

            {onBrowseGuides && (
              <button type="button" className="btn btn-ghost" onClick={onBrowseGuides}>
                Explore Educational Guides
              </button>
            )}
          </div>

          {/* Detailed Question Review List */}
          {showReview && (
            <div className="quiz-review-container">
              <h4 className="review-title">Comprehensive Answer Review</h4>
              <div className="review-list">
                {userAnswers.map((ua, idx) => (
                  <div key={idx} className={`review-item ${ua.isCorrect ? "pass" : "fail"}`}>
                    <div className="review-item-header">
                      <span className="review-num">Q{idx + 1}: {ua.topic}</span>
                      <span className={`review-status-tag ${ua.isCorrect ? "correct" : "incorrect"}`}>
                        {ua.isCorrect ? "✓ Correct" : "✕ Missed"}
                      </span>
                    </div>
                    <p className="review-question-text">{ua.question}</p>
                    <div className="review-answer-row">
                      <strong>Your Answer:</strong> {ua.chosenText}
                    </div>
                    <div className="review-rationale">
                      <strong>Takeaway:</strong> {ua.rationale}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
