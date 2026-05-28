'use strict';

const Conf = require('conf');

const store = new Conf({
  projectName: 'confluence-cli',
  schema: {
    profiles: {
      type: 'object',
      default: {},
    },
    activeProfile: {
      type: 'string',
      default: 'default',
    },
  },
});

// ─── Profiles ────────────────────────────────────────────────────────────────

function getAllProfiles() {
  return store.get('profiles') || {};
}

function getProfile(name) {
  const profiles = getAllProfiles();
  return profiles[name] || null;
}

function setProfile(name, profileData) {
  const profiles = getAllProfiles();
  profiles[name] = profileData;
  store.set('profiles', profiles);
}

function deleteProfile(name) {
  const profiles = getAllProfiles();
  if (!profiles[name]) return false;
  delete profiles[name];
  store.set('profiles', profiles);
  return true;
}

function profileExists(name) {
  return !!getProfile(name);
}

// ─── Active Profile ───────────────────────────────────────────────────────────

function getActiveProfileName() {
  return store.get('activeProfile') || 'default';
}

function setActiveProfile(name) {
  store.set('activeProfile', name);
}

/**
 * Lấy profile đang active, throw nếu chưa có config
 */
function getActiveProfile() {
  const name = getActiveProfileName();
  const profile = getProfile(name);
  if (!profile) {
    const err = new Error(
      `Chưa có profile "${name}". Chạy: confluence-cli config set`
    );
    err.code = 'NO_PROFILE';
    throw err;
  }
  return { name, ...profile };
}

/**
 * Lấy profile theo tên hoặc active profile nếu không truyền tên
 */
function resolveProfile(profileName) {
  if (profileName) {
    const profile = getProfile(profileName);
    if (!profile) {
      const err = new Error(`Profile "${profileName}" không tồn tại`);
      err.code = 'NO_PROFILE';
      throw err;
    }
    return { name: profileName, ...profile };
  }
  return getActiveProfile();
}

// ─── Config file path (để hiển thị cho user) ─────────────────────────────────

function getConfigPath() {
  return store.path;
}

module.exports = {
  getAllProfiles,
  getProfile,
  setProfile,
  deleteProfile,
  profileExists,
  getActiveProfileName,
  setActiveProfile,
  getActiveProfile,
  resolveProfile,
  getConfigPath,
};
