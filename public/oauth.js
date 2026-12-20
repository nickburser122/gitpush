const params = new URLSearchParams(location.search);
history.replaceState(null, "", location.pathname);
if (window.opener)
  window.opener.postMessage(
    {
      type: "gitpush-auth",
      code: params.get("code"),
      state: params.get("state"),
    },
    location.origin,
  );
else document.body.textContent = "Return to Gitpush to sign in again.";
