// SPDX-License-Identifier: GPL-3.0-only

import type {
  MessageRef, Poll, PollsPort, PollVote, TodosPort,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { editMessage, patchMessage, requireMessage } from '../chatState';
import { isDefined } from '../collect';
import {
  buildUserRef, emit, getNow, getWorld,
} from '../state';
import { SELF_ID, SELF_REF } from '../world';
import { FEATURED_PEOPLE } from '../world/people';
import { QUIZ, QUIZ_ANSWER_ID, QUIZ_VOTE_COUNTS } from '../world/showcase';

const VOTE_STEP_SECONDS = 1200;
const RECENT_VOTER_COUNT = 3;

export function createPollsPort(state: MemoryState): PollsPort {
  // What voters learn after they voted, by poll
  const correctOptions = new Map([[QUIZ.id, new Set([QUIZ_ANSWER_ID])]]);
  let lastOptionId = 0;

  function requirePoll(message: MessageRef) {
    const { poll } = requireMessage(state, message);
    if (!poll) throw new ProtocolError({ code: 'NOT_FOUND', message: 'The message has no poll' });
    return poll;
  }

  function savePoll(message: MessageRef, poll: Poll) {
    patchMessage(state, message, { poll });
    emit(state, { type: 'poll', poll });
    return Promise.resolve(poll);
  }

  return {
    vote(message, optionIds) {
      const poll = requirePoll(message);
      const hadVoted = poll.options.some(({ isChosen }) => isChosen);
      if (poll.isClosed || (poll.isVoteFinal && hadVoted)) {
        return Promise.reject(new ProtocolError({ code: 'FORBIDDEN', message: 'The vote is final' }));
      }

      // The correct options of the user's own quiz are known from the start
      const correct = correctOptions.get(poll.id)
        ?? new Set(poll.options.filter(({ isCorrect }) => isCorrect).map(({ id }) => id));
      const counts = poll.id === QUIZ.id ? QUIZ_VOTE_COUNTS : undefined;
      const hasVoted = optionIds.length > 0;

      return savePoll(message, {
        ...poll,
        totalVoters: (poll.totalVoters ?? 0) + Number(hasVoted) - Number(hadVoted),
        options: poll.options.map((option) => {
          const isChosen = optionIds.includes(option.id);
          return {
            ...option,
            voteCount: (option.voteCount ?? counts?.[option.id] ?? 0) + Number(isChosen) - Number(option.isChosen ?? 0),
            isChosen: isChosen || undefined,
            isCorrect: poll.isQuiz && correct.has(option.id) ? true : undefined,
          };
        }),
        recentVoters: poll.isPublic && hasVoted && !hadVoted
          ? [SELF_REF, ...poll.recentVoters ?? []].slice(0, RECENT_VOTER_COUNT) : poll.recentVoters,
      });
    },

    close: (message) => savePoll(message, { ...requirePoll(message), isClosed: true }),

    addOption(message, text) {
      const poll = requirePoll(message);
      return savePoll(message, {
        ...poll,
        options: [...poll.options, {
          id: `added-${++lastOptionId}`, text, voteCount: 0, addedBy: SELF_REF,
        }],
      });
    },

    // The current user leads the voters of an option they chose
    voters(message, { optionId, cursor, limit }) {
      const { users } = getWorld(state);
      const { date } = requireMessage(state, message);
      const option = requirePoll(message).options.find(({ id }) => id === optionId);
      const otherCount = (option?.voteCount ?? 0) - Number(option?.isChosen ?? 0);
      const ids = [...option?.isChosen ? [SELF_ID] : [], ...FEATURED_PEOPLE.slice(0, otherCount).map(({ id }) => id)];
      const start = Number(cursor ?? 0);
      const end = start + limit;
      const items = ids.map((id, index): PollVote => ({
        peer: buildUserRef(id), votedAt: date + (index + 1) * VOTE_STEP_SECONDS,
      })).slice(start, end);

      return Promise.resolve({
        items,
        next: end < ids.length ? String(end) : undefined,
        total: ids.length,
        users: items.map(({ peer }) => users.get(peer.id)).filter(isDefined),
      });
    },
  };
}

export function createTodosPort(state: MemoryState): TodosPort {
  function requireTodo(message: MessageRef) {
    const { todo } = requireMessage(state, message);
    if (!todo) throw new ProtocolError({ code: 'NOT_FOUND', message: 'The message has no list' });
    return todo;
  }

  return {
    setDone(message, { done, reopened }) {
      const todo = requireTodo(message);
      editMessage(state, message, {
        todo: {
          ...todo,
          items: todo.items.map((item) => {
            if (done.includes(item.id)) return { ...item, doneBy: SELF_REF, doneAt: getNow() };
            return reopened.includes(item.id) ? { ...item, doneBy: undefined, doneAt: undefined } : item;
          }),
        },
      });
      return Promise.resolve();
    },

    add(message, items) {
      const todo = requireTodo(message);
      editMessage(state, message, { todo: { ...todo, items: [...todo.items, ...items] } });
      return Promise.resolve();
    },
  };
}
