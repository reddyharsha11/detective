import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Lock, Send, Shield } from 'lucide-react';
import { Badge, Button, FloatingLabelInput, GlassCard } from './ui';

export default function VerificationQuiz({
  claimId,
  questions,
  attemptsRemaining,
  lastResult = null,
  onSubmitAnswers,
  isSubmitting
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState(() =>
    questions.map((q) => ({ questionId: q.questionId, answerText: '' }))
  );
  const [stepError, setStepError] = useState('');

  const totalQuestions = questions.length;
  const currentQuestion = questions[stepIndex];
  const currentAnswer =
    answers.find((a) => a.questionId === currentQuestion?.questionId)?.answerText || '';
  const isLocked = lastResult?.status === 'LOCKED';
  const progressPercent = totalQuestions > 0 ? Math.round(((stepIndex + 1) / totalQuestions) * 100) : 0;

  const handleTextChange = (qId, text) => {
    setStepError('');
    setAnswers((prev) =>
      prev.map((a) => (a.questionId === qId ? { ...a, answerText: text } : a))
    );
  };

  const handleNext = () => {
    if (!currentAnswer.trim()) {
      setStepError('Please enter an answer before continuing.');
      return;
    }
    setStepError('');
    setStepIndex((idx) => Math.min(totalQuestions - 1, idx + 1));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!currentAnswer.trim()) {
      setStepError('Please enter an answer before submitting.');
      return;
    }
    setStepError('');
    onSubmitAnswers(claimId, answers);
  };

  return (
    <GlassCard className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-subtle/20">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-2xl bg-lilac text-ink border-2 border-ink inline-flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Shield size={19} />
          </span>
          <div>
            <h2 className="font-display text-lg font-extrabold text-primary">
              Quick Ownership Check
            </h2>
            <p className="text-xs text-muted">
              Short words or simple English are okay &mdash; 50% score unlocks your pickup pass.
            </p>
          </div>
        </div>
        <Badge variant={attemptsRemaining <= 1 ? 'warning' : 'lime'}>
          Attempts left: {attemptsRemaining}
        </Badge>
      </div>

      {/* Live Feedback Region */}
      <div aria-live="polite">
        {lastResult && !lastResult.passed && (
          <div
            role="alert"
            className={`p-4 rounded-2xl border-2 text-sm space-y-1 ${
              isLocked
                ? 'bg-danger-bg border-danger-border text-danger'
                : 'bg-warning-bg border-warning-border text-warning'
            }`}
          >
            <p className="font-extrabold flex items-center gap-2">
              {isLocked && <Lock size={15} aria-hidden="true" />}
              <span>Score: {lastResult.score}% (50% required to pass)</span>
            </p>
            {isLocked ? (
              <p className="text-xs font-semibold">
                Maximum 5 attempts reached. Claim locked until{' '}
                {new Date(lastResult.lockedUntil).toLocaleString()}.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold">
                  {lastResult.attemptsRemaining} attempts remaining. Refine your description and resubmit.
                </p>
                {Array.isArray(lastResult.perQuestion) && lastResult.perQuestion.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {lastResult.perQuestion.map((pq, i) => (
                      <Badge
                        key={pq.questionId}
                        variant={pq.score >= 50 ? 'success' : 'neutral'}
                      >
                        Q{i + 1}: {Math.round(pq.score)}%
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {!isLocked && currentQuestion && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-primary">
              <span>
                Question {stepIndex + 1} of {totalQuestions}
              </span>
              <span>{progressPercent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Verification quiz progress"
              aria-valuenow={stepIndex + 1}
              aria-valuemin={1}
              aria-valuemax={totalQuestions}
              className="w-full h-3 rounded-full bg-elevated border border-subtle overflow-hidden"
            >
              <div
                className="h-full bg-lilac transition-all duration-theme"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-bold text-primary">{currentQuestion.questionText}</p>
            <FloatingLabelInput
              id={`quiz-answer-${currentQuestion.questionId}`}
              as="textarea"
              rows={3}
              required
              label="Your Answer (short words are fine)"
              placeholder="e.g., red ring near cap, black belt, scratch on back"
              value={currentAnswer}
              onChange={(e) => handleTextChange(currentQuestion.questionId, e.target.value)}
              error={stepError}
              helperText="Spelling mistakes or short words will still count if the meaning matches."
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              disabled={stepIndex === 0 || isSubmitting}
              onClick={() => {
                setStepError('');
                setStepIndex((idx) => Math.max(0, idx - 1));
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </Button>

            {stepIndex < totalQuestions - 1 ? (
              <Button type="button" onClick={handleNext}>
                <span>Next</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            ) : (
              <Button type="submit" variant="dark" loading={isSubmitting}>
                <Send size={16} aria-hidden="true" />
                <span>{isSubmitting ? 'Evaluating Answers...' : 'Submit Answers'}</span>
              </Button>
            )}
          </div>
        </form>
      )}
    </GlassCard>
  );
}
