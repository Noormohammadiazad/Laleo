// SPDX-License-Identifier: GPL-3.0-only

import type { Page } from './entities';
import type { MessageRef, PeerRef } from './refs';
import type { FormattedText } from './text';

export type PollOption = {
  // Unique within the poll
  id: string;
  text: FormattedText;
  // Absent while the current user may not see the results
  voteCount?: number;
  isChosen?: true;
  // A right answer of a quiz, once the current user may know it
  isCorrect?: true;
  // Who suggested the option, when it was not the author
  addedBy?: PeerRef;
};

export type Poll = {
  id: string;
  question: FormattedText;
  options: PollOption[];
  // Everyone in the chat can see who voted for what
  isPublic?: true;
  isMultipleChoice?: true;
  // The options include right answers, which show after voting
  isQuiz?: true;
  isClosed?: true;
  closesAt?: number;
  // A vote cannot be taken back or changed
  isVoteFinal?: true;
  // Voters can suggest options with `PollsPort.addOption`
  canAddOptions?: true;
  // The current user made it and can close it
  isOwn?: true;
  totalVoters?: number;
  // For public polls
  recentVoters?: PeerRef[];
  // Shown after voting in a quiz
  explanation?: FormattedText;
};

export type NewPoll = Pick<Poll, 'question' | 'isPublic' | 'isMultipleChoice' | 'isQuiz' | 'isVoteFinal'
  | 'canAddOptions' | 'explanation' | 'closesAt'> & {
    options: FormattedText[];
    // Indices of the right answers of a quiz
    correctOptions?: number[];
  };

export type PollVote = {
  peer: PeerRef;
  votedAt: number;
};

// The backend reports changed results with `poll` updates, also for the current user's own votes
export interface PollsPort {
  // An empty list takes the vote back
  vote(message: MessageRef, optionIds: string[]): Promise<Poll>;
  close(message: MessageRef): Promise<Poll>;
  addOption?(message: MessageRef, text: FormattedText): Promise<Poll>;
  // Who chose an option of a public poll
  voters(message: MessageRef, query: { optionId: string; cursor?: string; limit: number }): Promise<Page<PollVote>>;
}

export type TodoItem = {
  // A positive integer, unique within the list
  id: number;
  text: FormattedText;
  doneBy?: PeerRef;
  doneAt?: number;
};

export type TodoList = {
  title: FormattedText;
  items: TodoItem[];
  canOthersAdd?: true;
  canOthersComplete?: true;
};

// The changed list arrives as a `message.edit` update
export interface TodosPort {
  setDone(message: MessageRef, change: { done: number[]; reopened: number[] }): Promise<void>;
  add(message: MessageRef, items: Pick<TodoItem, 'id' | 'text'>[]): Promise<void>;
}
