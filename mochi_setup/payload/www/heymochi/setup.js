// Display the room address on the current Home Assistant instance.
document.getElementById('room-url').textContent = new URL('index.html', window.location.href).href;
