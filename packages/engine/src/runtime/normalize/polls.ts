// SPDX-License-Identifier: GPL-3.0-only

import type {
  NewPoll, Poll, PollOption, TodoList,
} from '@laleo/protocol';

import type {
  ApiMediaTodo, ApiMessagePoll, ApiNewPoll, ApiPollResult, ApiTodoList,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { buildEngineIds } from './peers';
import { buildApiFormattedText, buildFormattedText } from './text';

export function buildApiPoll(context: NormalizeContext, poll: Poll): ApiMessagePoll {
  const hasResults = poll.options.some(({ voteCount, isChosen }) => voteCount !== undefined || isChosen);

  return {
    mediaType: 'poll',
    summary: {
      id: poll.id,
      hash: '',
      question: buildApiFormattedText(context, poll.question),
      answers: poll.options.map(({ id, text, addedBy }) => ({
        option: id,
        text: buildApiFormattedText(context, text),
        addedByPeerId: addedBy && context.identity.toEngineId(addedBy),
      })),
      isPublic: poll.isPublic,
      isMultipleChoice: poll.isMultipleChoice,
      isQuiz: poll.isQuiz,
      isClosed: poll.isClosed,
      isRevoteDisabled: poll.isVoteFinal,
      canAddAnswers: poll.canAddOptions,
      isCreator: poll.isOwn,
      closeDate: poll.closesAt,
    },
    results: {
      resultByOption: hasResults ? Object.fromEntries(
        poll.options.map((option) => [option.id, buildApiPollResult(option)]),
      ) : undefined,
      totalVoters: poll.totalVoters,
      recentVoterIds: poll.recentVoters && buildEngineIds(context, poll.recentVoters),
      solution: poll.explanation?.text,
      solutionEntities: poll.explanation && buildApiFormattedText(context, poll.explanation).entities,
    },
  };
}

function buildApiPollResult({
  id, voteCount = 0, isChosen, isCorrect,
}: PollOption): ApiPollResult {
  return {
    option: id, votersCount: voteCount, isChosen, isCorrect,
  };
}

export function buildNewPoll(
  context: NormalizeContext, { summary, correctAnswers, solution, solutionEntities }: ApiNewPoll, now: number,
): NewPoll {
  return {
    question: buildFormattedText(context, summary.question.text, summary.question.entities),
    options: summary.answers.map(({ text }) => buildFormattedText(context, text.text, text.entities)),
    correctOptions: summary.isQuiz ? correctAnswers : undefined,
    explanation: solution ? buildFormattedText(context, solution, solutionEntities) : undefined,
    isPublic: summary.isPublic,
    isMultipleChoice: summary.isMultipleChoice,
    isQuiz: summary.isQuiz,
    isVoteFinal: summary.isRevoteDisabled,
    canAddOptions: summary.canAddAnswers,
    closesAt: summary.closeDate ?? (summary.closePeriod ? now + summary.closePeriod : undefined),
  };
}

export function buildApiTodo(context: NormalizeContext, todo: TodoList): ApiMediaTodo {
  return {
    mediaType: 'todo',
    todo: {
      title: buildApiFormattedText(context, todo.title),
      items: todo.items.map(({ id, text }) => ({ id, title: buildApiFormattedText(context, text) })),
      othersCanAppend: todo.canOthersAdd,
      othersCanComplete: todo.canOthersComplete,
    },
    completions: todo.items.filter(({ doneBy }) => doneBy).map(({ id, doneBy, doneAt = 0 }) => ({
      itemId: id, completedBy: context.identity.toEngineId(doneBy!), completedAt: doneAt,
    })),
  };
}

export function buildTodoList(context: NormalizeContext, todo: ApiTodoList): TodoList {
  return {
    title: buildFormattedText(context, todo.title.text, todo.title.entities),
    items: buildTodoItems(context, todo.items),
    canOthersAdd: todo.othersCanAppend ? true : undefined,
    canOthersComplete: todo.othersCanComplete ? true : undefined,
  };
}

export function buildTodoItems(context: NormalizeContext, items: ApiTodoList['items']) {
  return items.map(({ id, title }) => ({ id, text: buildFormattedText(context, title.text, title.entities) }));
}
