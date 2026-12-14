export const IPC_CHANNELS = {
  GET_USERS: 'trustloop:get-users',
  GET_ACTIVE_USER: 'trustloop:get-active-user',
  SELECT_USER: 'trustloop:select-user',
  CREATE_USER: 'trustloop:create-user',
  DELETE_USER: 'trustloop:delete-user',
  GET_SETTINGS: 'trustloop:get-settings',
  UPDATE_SETTINGS: 'trustloop:update-settings',
  GET_MATCHES: 'trustloop:get-matches',
  SAVE_CHECKPOINT: 'trustloop:save-checkpoint',
  DISCARD_MATCH: 'trustloop:discard-match',
  GET_STORAGE_PATH: 'trustloop:get-storage-path',
} as const;
