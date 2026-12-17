// ==UserScript==
// @name         streamtweaks
// @namespace    https://github.com/13c37/kicktweaks
// @version      0.5.1
// @description  Small tweaks for Kick and Twitch in one script, each with its own switch: scroll over the volume slider to change the volume, and on Kick streams and VODs that don't reload when you resize the window, VOD resume and a sidebar that stays as you left it. Works next to 7TV, NipahTV and Kick Enhancer.
// @author       13c37
// @license      MIT
// @homepageURL  https://github.com/13c37/streamtweaks
// @supportURL   https://github.com/13c37/streamtweaks/issues
// @downloadURL  https://raw.githubusercontent.com/13c37/streamtweaks/main/streamtweaks.user.js
// @updateURL    https://raw.githubusercontent.com/13c37/streamtweaks/main/streamtweaks.user.js
// @match        https://kick.com/*
// @exclude      https://kick.com/dashboard*
// @match        https://www.twitch.tv/*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      assets.kick.com
// @sandbox      JavaScript
// @inject-into  page
// @run-at       document-start
// @noframes
// ==/UserScript==
