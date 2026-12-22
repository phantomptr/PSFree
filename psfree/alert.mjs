/* Copyright (C) 2023-2025 anonymous

This file is part of PSFree.

PSFree is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

PSFree is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.  */

// We can't just open a console on the ps4 browser, so every failure has to be
// surfaced to the page. The UI installs window.__psfreeUI to show the error and
// handle retries. Keep a plain alert() fallback for standalone use.

function describeError(reason) {
  if (reason === null || reason === undefined) {
    return "Unknown error";
  }
  if (typeof reason === "object") {
    const name = reason.name ? `${reason.name}: ` : "";
    const message = reason.message !== undefined ? reason.message : String(reason);
    return `${name}${message}`;
  }
  return String(reason);
}

function reportError(reason, stage) {
  const ui = window.__psfreeUI;
  if (ui && typeof ui.fail === "function") {
    ui.fail(reason, stage);
    return;
  }
  const stack = reason && reason.stack ? `\n${reason.stack}` : "";
  alert(`Unhandled error\n${describeError(reason)}${stack}`);
}

addEventListener("unhandledrejection", (event) => {
  reportError(event.reason, "webkit");
});

addEventListener("error", (event) => {
  reportError(event.error || event.message || "Unknown error", "webkit");
  return true;
});

// We have to dynamically import the program if we want to catch its syntax
// errors.
import("./psfree.mjs").catch((e) => reportError(e, "webkit"));
