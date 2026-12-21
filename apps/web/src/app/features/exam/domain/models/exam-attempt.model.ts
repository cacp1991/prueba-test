import type {
  AttemptQuestionDto,
  AttemptReviewDto,
  AttemptSessionDto,
  SaveAnswerRequestDto,
} from '@app/shared';

export type ExamSession = AttemptSessionDto;
export type ExamReview = AttemptReviewDto;
export type ExamQuestion = AttemptQuestionDto;
export type SaveAnswerInput = SaveAnswerRequestDto;
