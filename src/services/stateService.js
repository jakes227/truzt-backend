const userStates = new Map();

function setState(userId, state, data = {}) {
  userStates.set(userId, {
    state,
    data,
  });
}

function getState(userId) {
  return userStates.get(userId);
}

function clearState(userId) {
  userStates.delete(userId);
}

module.exports = {
  setState,
  getState,
  clearState,
};