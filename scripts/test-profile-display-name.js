const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('--- Testing Profile Inline Display Name & Top Toast ---');

const profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
const styleCss = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');

// 1. Structure: No intrusive dropdown edit group
assert(!profileHtml.includes('id="name-edit-group"'), 'profile.html must not contain the jarring #name-edit-group');
assert(!profileHtml.includes('id="display-name-save"'), 'profile.html must not have separate Save button block');
assert(!profileHtml.includes('id="display-name-cancel"'), 'profile.html must not have separate Cancel button block');
assert(!profileHtml.includes('id="name-feedback"'), 'profile.html must not have separate name feedback div');

// 2. In-place editable elements
assert(profileHtml.includes('class="profile-card__name-wrapper"'), 'profile.html must have .profile-card__name-wrapper');
assert(profileHtml.includes('id="profile-display-name"'), 'profile.html must have #profile-display-name');
assert(profileHtml.includes('id="display-name-input"'), 'profile.html must have #display-name-input');
assert(profileHtml.includes('class="profile-card__name-input"'), 'input must have .profile-card__name-input class');
assert(profileHtml.includes('id="profile-trusted-badge"'), 'profile.html must have #profile-trusted-badge slot');

// 3. Logic & interaction
assert(profileHtml.includes('function startEditingName'), 'profile.html must define startEditingName');
assert(profileHtml.includes('function cancelEditingName'), 'profile.html must define cancelEditingName');
assert(profileHtml.includes('function saveDisplayName'), 'profile.html must define saveDisplayName');
assert(profileHtml.includes("showTopToast('Display name must be 2–20 characters', null, 'error')"), 'Length validation must trigger top toast error');
assert(profileHtml.includes("showTopToast(msg, null, 'success')"), 'Success save must trigger top toast success');

// 4. Keyboard shortcuts & click-to-edit
assert(profileHtml.includes("e.key === 'Enter'"), 'Must handle Enter key');
assert(profileHtml.includes("e.key === 'Escape'"), 'Must handle Escape key');
assert(profileHtml.includes("nameInput.addEventListener('blur'"), 'Must handle blur auto-save');
assert(profileHtml.includes("profile-display-name').addEventListener('click'"), 'Must trigger edit on name click');

// 5. CSS definitions
assert(styleCss.includes('.profile-card__name-wrapper'), 'style.css must define .profile-card__name-wrapper');
assert(styleCss.includes('.profile-card__username:hover'), 'style.css must define .profile-card__username:hover');
assert(styleCss.includes('.profile-card__name-input'), 'style.css must define .profile-card__name-input');
assert(styleCss.includes('.profile-top-toast.profile-top-toast--error'), 'style.css must define .profile-top-toast--error');
assert(styleCss.includes('.profile-top-toast.profile-top-toast--success'), 'style.css must define .profile-top-toast--success');

console.log('✓ All profile inline display name tests passed successfully!');
