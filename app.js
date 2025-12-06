/**
 * app.js - frontend for Pac-Man Maze Solver
 */

const API_BASE = "http://127.0.0.1:8080/api"; // change if backend uses different host/port

// State
let currentGrid = null;
let currentPath = [];
let ghosts = [];
let pacmanPos = null;
let animTimer = null;
let ghostTimer = null;
let score = 0;
let playing = false;

// Auth State
let currentUser = null;
let isLoginMode = true;

// DOM
const mazeContainer = document.getElementById("mazeContainer");
const mazeSelect = document.getElementById("mazeSelect");
const scoreValue = document.getElementById("scoreValue");
const btnLoad = document.getElementById("btnLoad");
const btnSolve = document.getElementById("btnSolve");
const btnPlay = document.getElementById("btnPlay");
const btnReset = document.getElementById("btnReset");

// Auth DOM
const userDisplay = document.getElementById("user-display");
const authModal = document.getElementById("auth-modal");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authToggleBtn = document.getElementById("auth-toggle-btn");
const authCancelBtn = document.getElementById("auth-cancel-btn");
const messageArea = document.getElementById("message-area");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");

// Leaderboard DOM
const leaderboardContainer = document.getElementById("leaderboardContainer");
const leaderboardMazeName = document.getElementById("leaderboardMazeName");
const leaderboardList = document.getElementById("leaderboardList");

// Rating DOM
const mazeRatingContainer = document.getElementById("mazeRatingContainer");
const ratingMazeName = document.getElementById("ratingMazeName");
const averageRatingValue = document.getElementById("averageRatingValue");
const totalRatingsCount = document.getElementById("totalRatingsCount");
const userRatingStars = document.getElementById("userRatingStars");
const userRatingMessage = document.getElementById("userRatingMessage");

// Comments DOM
const commentsContainer = document.getElementById("commentsContainer");
const commentsMazeName = document.getElementById("commentsMazeName");
const commentsList = document.getElementById("commentsList");
const commentForm = document.getElementById("commentForm");
const commentText = document.getElementById("commentText");


// --------------- Event Listeners ------------------

btnLoad.addEventListener("click", loadMaze);
btnSolve.addEventListener("click", solveMaze);
btnPlay.addEventListener("click", () => {
  if (!playing) animatePath(currentPath);
});
btnReset.addEventListener("click", resetView);

window.addEventListener("load", () => {
    loadMazeList();
    updateUIAfterLogout();
});

authCancelBtn.addEventListener("click", closeAuthModal);
authToggleBtn.addEventListener("click", () => openAuthModal(!isLoginMode));
authForm.addEventListener("submit", handleAuthFormSubmit);
userRatingStars.addEventListener("click", handleStarRatingClick);
userRatingStars.addEventListener("mouseover", handleStarRatingHover);
userRatingStars.addEventListener("mouseout", handleStarRatingOut);
commentForm.addEventListener("submit", handleCommentSubmit);


// --------------- Auth ------------------

function openAuthModal(isLogin = true) {
    isLoginMode = isLogin;
    authTitle.textContent = isLogin ? "Login" : "Register";
    authSubmitBtn.textContent = isLogin ? "Login" : "Register";
    authToggleBtn.textContent = isLogin ? "Need to register?" : "Have an account?";
    messageArea.textContent = "";
    messageArea.style.color = "#d93025";
    authForm.reset();
    authModal.style.display = "flex";
    usernameInput.focus();
}

function closeAuthModal() {
    authModal.style.display = "none";
}

function updateUIAfterLogin(user) {
    currentUser = user;
    userDisplay.innerHTML = `<span>Welcome, <strong>${currentUser.username}</strong></span> <button id="btnLogout" class="btn small">Logout</button>`;
    document.getElementById("btnLogout").addEventListener("click", handleLogout);
    closeAuthModal();
    if (mazeSelect.value) {
        fetchAndDisplayLeaderboard(mazeSelect.value);
        fetchAndDisplayRatings(mazeSelect.value);
        fetchAndDisplayComments(mazeSelect.value);
    }
}

function updateUIAfterLogout() {
    currentUser = null;
    userDisplay.innerHTML = `<button id="btnLogin" class="btn">Login</button>`;
    document.getElementById("btnLogin").addEventListener("click", () => openAuthModal(true));
    if (mazeSelect.value) {
        fetchAndDisplayLeaderboard(mazeSelect.value);
        fetchAndDisplayRatings(mazeSelect.value);
        fetchAndDisplayComments(mazeSelect.value);
    }
}

async function handleAuthFormSubmit(event) {
    event.preventDefault();
    const username = usernameInput.value;
    const password = passwordInput.value;
    const endpoint = isLoginMode ? "/login" : "/register";
    messageArea.textContent = "";

    try {
        const res = await fetch(API_BASE + endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "An unknown error occurred.");

        if (isLoginMode) {
            updateUIAfterLogin(data.user);
        } else {
            messageArea.style.color = "green";
            messageArea.textContent = "Registration successful! Please log in.";
            setTimeout(() => { openAuthModal(true); }, 1500);
        }
    } catch (error) {
        messageArea.style.color = "#d93025";
        messageArea.textContent = error.message;
    }
}

async function handleLogout() {
    updateUIAfterLogout(); 
    try {
        await fetch(API_BASE + "/logout", { method: "POST" });
    } catch (error) {
        console.error("Logout API call failed:", error);
    }
}

// --------------- Leaderboard ------------------

async function fetchAndDisplayLeaderboard(mazeName) {
    leaderboardMazeName.textContent = mazeName;
    leaderboardList.innerHTML = "<li>Loading...</li>";

    try {
        const response = await fetch(`${API_BASE}/leaderboard/${encodeURIComponent(mazeName)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to fetch leaderboard.");

        if (data.leaderboard && data.leaderboard.length > 0) {
            leaderboardList.innerHTML = "";
            data.leaderboard.forEach((entry, index) => {
                const li = document.createElement("li");
                li.innerHTML = `<span>${index + 1}. ${entry.username}</span> <span>${entry.high_score}</span>`;
                leaderboardList.appendChild(li);
            });
        } else {
            leaderboardList.innerHTML = "<li>No scores yet. Be the first!</li>";
        }
    } catch (error) {
        console.error("Error fetching leaderboard:", error);
        leaderboardList.innerHTML = "<li>Error loading leaderboard.</li>";
    }
}

// --------------- Ratings ------------------

async function fetchAndDisplayRatings(mazeName) {
    ratingMazeName.textContent = mazeName;
    userRatingMessage.textContent = currentUser ? "Click a star to rate!" : "Login to rate this maze.";
    userRatingMessage.style.color = currentUser ? "inherit" : "var(--muted)";
    commentText.placeholder = currentUser ? "Leave a comment..." : "Login to leave a comment...";
    commentText.disabled = !currentUser;

    Array.from(userRatingStars.children).forEach(star => {
        star.classList.remove("selected");
        star.style.pointerEvents = currentUser ? "auto" : "none";
    });

    try {
        const userIdParam = currentUser ? `?user_id=${currentUser.id}` : '';
        const response = await fetch(`${API_BASE}/maze/${encodeURIComponent(mazeName)}/ratings${userIdParam}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to fetch ratings.");

        averageRatingValue.textContent = data.average_rating ? data.average_rating.toFixed(1) : '0.0';
        totalRatingsCount.textContent = data.total_ratings;

        if (currentUser && data.user_rating) {
            Array.from(userRatingStars.children).forEach(star => {
                if (parseInt(star.dataset.rating) <= data.user_rating) {
                    star.classList.add("selected");
                }
            });
            userRatingMessage.textContent = `You rated this maze ${data.user_rating} stars.`;
        }
    } catch (error) {
        console.error("Error fetching ratings:", error);
        averageRatingValue.textContent = 'N/A';
        totalRatingsCount.textContent = 'N/A';
    }
}

async function submitRating(mazeName, userId, rating) {
    try {
        const response = await fetch(`${API_BASE}/maze/${encodeURIComponent(mazeName)}/rate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: userId, rating: rating }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to submit rating.");
        console.log("Rating submitted:", data.message);
        fetchAndDisplayRatings(mazeName);
    } catch (error) {
        console.error("Error submitting rating:", error);
        userRatingMessage.textContent = error.message;
        userRatingMessage.style.color = "#d93025";
    }
}

function handleStarRatingClick(event) {
    if (!currentUser) {
        alert("Please login to rate mazes.");
        openAuthModal(true);
        return;
    }
    const star = event.target.closest('.star');
    if (star) {
        const rating = parseInt(star.dataset.rating);
        const mazeName = mazeSelect.value;
        if (mazeName) submitRating(mazeName, currentUser.id, rating);
    }
}

function handleStarRatingHover(event) {
    if (!currentUser) return;
    const hoverRating = event.target.closest('.star') ? parseInt(event.target.closest('.star').dataset.rating) : 0;
    Array.from(userRatingStars.children).forEach(star => {
        if (parseInt(star.dataset.rating) <= hoverRating) star.classList.add("selected");
        else star.classList.remove("selected");
    });
}

function handleStarRatingOut() {
    if (currentUser && mazeSelect.value) {
        fetchAndDisplayRatings(mazeSelect.value);
    } else {
        Array.from(userRatingStars.children).forEach(star => star.classList.remove("selected"));
    }
}

// --------------- Comments ------------------

async function fetchAndDisplayComments(mazeName) {
    commentsMazeName.textContent = mazeName;
    commentsList.innerHTML = "<li>Loading comments...</li>";

    try {
        const response = await fetch(`${API_BASE}/maze/${encodeURIComponent(mazeName)}/comments`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to fetch comments.");

        if (data.comments && data.comments.length > 0) {
            commentsList.innerHTML = "";
            data.comments.forEach(comment => {
                const li = document.createElement("div");
                li.className = "comment-item";
                const date = new Date(comment.created_at).toLocaleString();
                li.innerHTML = `
                    <div class="comment-header">
                        <span class="username">${comment.username}</span>
                        <span class="timestamp">${date}</span>
                    </div>
                    <p class="comment-text">${comment.comment_text}</p>`;
                commentsList.appendChild(li);
            });
        } else {
            commentsList.innerHTML = "<li>No comments yet.</li>";
        }
    } catch (error) {
        console.error("Error fetching comments:", error);
        commentsList.innerHTML = "<li>Error loading comments.</li>";
    }
}

async function handleCommentSubmit(event) {
    event.preventDefault();
    if (!currentUser) {
        alert("Please login to comment.");
        openAuthModal(true);
        return;
    }
    const mazeName = mazeSelect.value;
    const comment = commentText.value.trim();
    if (!mazeName || !comment) return;

    try {
        const response = await fetch(`${API_BASE}/maze/${encodeURIComponent(mazeName)}/comment`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: currentUser.id, comment_text: comment }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to post comment.");
        commentForm.reset();
        fetchAndDisplayComments(mazeName);
    } catch (error) {
        console.error("Error submitting comment:", error);
        alert(`Error: ${error.message}`);
    }
}

// --------------- API / Core Game Logic ------------------

async function loadMazeList(){
  try {
    const res = await fetch(`${API_BASE}/mazes`);
    const data = await res.json();
    mazeSelect.innerHTML = "";
    (data.mazes || []).forEach(n => {
      const opt = document.createElement("option");
      opt.value = n; opt.textContent = n;
      mazeSelect.appendChild(opt);
    });
    if (mazeSelect.options.length) {
        mazeSelect.selectedIndex = 0;
        loadMaze();
    }
  } catch (e) {
    console.error("loadMazeList:", e);
    alert("Could not load maze list. Is the backend running?");
  }
}

async function loadMaze(){
  stopAll();
  const name = mazeSelect.value;
  if (!name) return alert("Select a maze.");
  try {
    const res = await fetch(`${API_BASE}/maze/${encodeURIComponent(name)}`);
    if (!res.ok) throw new Error("maze not found");
    const data = await res.json();
    currentGrid = data.grid;
    currentPath = [];
    ghosts = [];
    pacmanPos = null;
    score = 0;
    updateScore();
    drawGrid(currentGrid);
    fetchAndDisplayLeaderboard(name);
    fetchAndDisplayRatings(name);
    fetchAndDisplayComments(name);
  } catch (e) {
    console.error("loadMaze:", e);
    alert("Failed to load maze: "+e.message);
  }
}

async function solveMaze(){
  stopAll();
  const name = mazeSelect.value;
  if (!name) return alert("Select a maze.");
  try {
    const res = await fetch(`${API_BASE}/solve/${encodeURIComponent(name)}`);
    if (!res.ok) {
      const j = await res.json().catch(()=>({error:""}));
      throw new Error(j.error || "Cannot solve");
    }
    const data = await res.json();
    if (data.visited) markVisited(data.visited);
    currentPath = data.path || [];
    markSolution(currentPath);
  } catch (e) {
    console.error("solveMaze:", e);
    alert("Failed to solve: "+e.message);
  }
}

// --------------- Draw ------------------
function drawGrid(grid){
  mazeContainer.innerHTML = "";
  if (!grid) return;

  let pacFound = false;
  ghosts = [];

  for (let r=0; r<grid.length; r++){
    const rowDiv = document.createElement("div");
    rowDiv.className = "row";
    for (let c=0; c<grid[r].length; c++){
      const ch = grid[r][c];
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;

      if (ch === "#") cell.classList.add("wall");
      else cell.classList.add("path");

      if (ch === "P" && !pacFound) {
        pacFound = true;
        pacmanPos = [r,c];
        addPacman(cell);
      }
      if (ch === "F") addFood(cell);
      if (ch === "G") {
        const id = ghosts.length;
        const g = {x:r,y:c,id,elem:null,dir:randomDir()};
        ghosts.push(g);
        addGhost(cell, g);
      }

      rowDiv.appendChild(cell);
    }
    mazeContainer.appendChild(rowDiv);
  }

  if (ghosts.length === 0) {
    for (let r = grid.length-1; r>=0 && ghosts.length===0; r--) {
      for (let c = grid[r].length-1; c>=0 && ghosts.length===0; c--) {
        if (grid[r][c] !== "#" && !(pacmanPos && pacmanPos[0]===r && pacmanPos[1]===c)) {
          const cell = mazeContainer.children[r].children[c];
          const g = {x:r,y:c,id:ghosts.length,elem:null,dir:randomDir()};
          ghosts.push(g);
          addGhost(cell,g);
        }
      }
    }
  }
}

// ---------- DOM helpers ----------
function addPacman(cell){
  cell.classList.add("pacman");
  const s = document.createElement("span");
  s.className = "emoji pacman";
  s.textContent = "😋";
  cell.appendChild(s);
}

function addFood(cell){
  cell.classList.add("food");
  const s = document.createElement("span");
  s.className = "emoji food";
  s.textContent = "🍓";
  cell.appendChild(s);
}

function addGhost(cell, ghost){
  cell.classList.add("ghost");
  const s = document.createElement("span");
  s.className = "emoji ghost";
  s.textContent = "👻";
  cell.appendChild(s);
  ghost.elem = s;
}

// ---------- marking visited / solution ----------
function markVisited(list){
  (list||[]).forEach(([x,y])=>{
    const row = mazeContainer.children[x];
    if (!row) return;
    const cell = row.children[y];
    if (cell && !cell.classList.contains("pacman") && !cell.classList.contains("food") && !cell.classList.contains("ghost")) {
        cell.classList.add("visited");
    }
  });
}

function markSolution(path){
  for (let r=0;r<mazeContainer.children.length;r++){
    for (let c=0;c<mazeContainer.children[r].children.length;c++){
      mazeContainer.children[r].children[c].classList.remove("solution");
    }
  }
  (path||[]).forEach(([x,y])=>{
    const row = mazeContainer.children[x];
    if (!row) return;
    const cell = row.children[y];
    if (cell && !cell.classList.contains("pacman") && !cell.classList.contains("food") && !cell.classList.contains("ghost")) {
        cell.classList.add("solution");
    }
  });
}

// ---------- animation ----------

function animatePath(path){
  if (!path || path.length===0) return alert("No path — press Solve first.");
  stopAll();
  playing = true;

  if (!pacmanPos) {
    pacmanPos = path[0].slice();
    const c = mazeContainer.children[pacmanPos[0]].children[pacmanPos[1]];
    if (c) addPacman(c);
  }

  let i = 0;
  const tick = 120;

  ghostTimer = setInterval(() => moveGhosts(), Math.max(90, tick - 20));

  animTimer = setInterval(() => {
    if (i >= path.length) {
      clearInterval(animTimer);
      animTimer = null;
      playing = false;
      clearInterval(ghostTimer);
      ghostTimer = null;

      if (currentUser && mazeSelect.value) {
          const mazeName = mazeSelect.value;
          const userId = currentUser.id;
          const finalScore = score;
          fetch(`${API_BASE}/score`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ user_id: userId, maze_name: mazeName, score: finalScore }),
          })
          .then(res => res.json())
          .then(data => {
              console.log("Score submitted:", data.message);
              fetchAndDisplayLeaderboard(mazeName);
              fetchAndDisplayRatings(mazeName);
          })
          .catch(err => {
              console.error("Score submission failed:", err);
              fetchAndDisplayLeaderboard(mazeName);
              fetchAndDisplayRatings(mazeName);
          });
      }
      return;
    }
    const [x,y] = path[i];
    movePacmanTo(x,y);

    const cell = mazeContainer.children[x]?.children[y];
    if (cell && cell.classList.contains("food")) {
      const f = cell.querySelector(".emoji.food");
      if (f) f.remove();
      cell.classList.remove("food");
      score += 25;
      updateScore();
    }

    ghosts.forEach(g=>{
      if (g.x === x && g.y === y) handlePacmanCaught();
    });

    i++;
  }, tick);
}

function movePacmanTo(nx, ny){
  if (!pacmanPos) pacmanPos = [nx,ny];

  const [pr,pc] = pacmanPos;
  const oldCell = mazeContainer.children[pr]?.children[pc];
  if (oldCell) {
    oldCell.classList.remove("pacman");
    const pac = oldCell.querySelector(".emoji.pacman");
    if (pac) pac.remove();
  }

  const newCell = mazeContainer.children[nx]?.children[ny];
  if (newCell) {
    newCell.classList.remove("solution");
    newCell.classList.add("pacman");
    const s = document.createElement("span");
    s.className = "emoji pacman";
    s.textContent = "😋";
    newCell.appendChild(s);
  }
  pacmanPos = [nx,ny];
}

// ---------- ghost movement logic ----------
function moveGhosts(){
  if (!ghosts.length || !currentGrid) return;

  for (let gi=0; gi<ghosts.length; gi++){
    const g = ghosts[gi];

    const oldCell = mazeContainer.children[g.x]?.children[g.y];
    if (oldCell) {
      const span = oldCell.querySelector(".emoji.ghost");
      if (span) span.remove();
      oldCell.classList.remove("ghost");
    }

    let chaseProb = 0.25;
    if (pacmanPos) {
      const dist = Math.abs(pacmanPos[0]-g.x) + Math.abs(pacmanPos[1]-g.y);
      if (dist <= 6) chaseProb = 0.7;
      if (currentPath && currentPath.length > 0) {
        let rem = Infinity;
        for (let i=0;i<currentPath.length;i++){
          if (currentPath[i][0] === pacmanPos[0] && currentPath[i][1] === pacmanPos[1]) {
            rem = currentPath.length - i - 1;
            break;
          }
        }
        if (rem <= 4) chaseProb = Math.max(0.12, chaseProb - 0.45);
      }
    }

    let chosenDir = g.dir;
    if (Math.random() < chaseProb && pacmanPos) {
      const dx = pacmanPos[0] - g.x;
      const dy = pacmanPos[1] - g.y;
      const cand = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx > 0) cand.push([1,0]); else if (dx < 0) cand.push([-1,0]);
        if (dy > 0) cand.push([0,1]); else if (dy < 0) cand.push([0,-1]);
      } else {
        if (dy > 0) cand.push([0,1]); else if (dy < 0) cand.push([0,-1]);
        if (dx > 0) cand.push([1,0]); else if (dx < 0) cand.push([-1,0]);
      }
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(d=>{
        if (!cand.find(x=>x[0]===d[0] && x[1]===d[1])) cand.push(d);
      });

      let moved=false;
      for (let d of cand){
        const nx = g.x + d[0], ny = g.y + d[1];
        if (canMove(nx,ny)) { chosenDir = d; moved=true; break; }
      }
      if (!moved) chosenDir = randomDir();
    } else {
      if (Math.random() < 0.45) chosenDir = randomDir();
    }

    let nx = g.x + chosenDir[0], ny = g.y + chosenDir[1];
    if (!canMove(nx,ny)) {
      const tries = [[1,0],[-1,0],[0,1],[0,-1]];
      shuffle(tries);
      let ok=false;
      for (let d of tries){
        if (canMove(g.x + d[0], g.y + d[1])) {
          chosenDir = d; nx = g.x + d[0]; ny = g.y + d[1]; ok=true; break;
        }
      }
      if (!ok) { nx = g.x; ny = g.y; }
    }

    g.x = nx; g.y = ny; g.dir = chosenDir;

    const newCell = mazeContainer.children[g.x]?.children[g.y];
    if (newCell) {
      newCell.classList.add("ghost");
      const s = document.createElement("span");
      s.className = "emoji ghost";
      s.textContent = "👻";
      newCell.appendChild(s);
      g.elem = s;
    }

    if (pacmanPos && g.x === pacmanPos[0] && g.y === pacmanPos[1]) {
      handlePacmanCaught();
    }
  } 
}

// ---------- collision handler ----------
function handlePacmanCaught(){
  score = Math.max(0, score - 20);
  updateScore();
  if (animTimer) {
    clearInterval(animTimer);
    animTimer = null;
  }
  if (ghostTimer) {
    clearInterval(ghostTimer);
    ghostTimer = null;
  }
  playing = false;
  alert("A ghost caught Pac-Man! Press Reset or animate again.");
}

// ---------- helpers ----------
function canMove(r,c){
  if (!currentGrid) return false;
  if (r < 0 || c < 0 || r >= currentGrid.length) return false;
  if (c >= currentGrid[r].length) return false;
  return currentGrid[r][c] !== "#";
}

function randomDir(){
  const ds = [[1,0],[-1,0],[0,1],[0,-1]];
  return ds[Math.floor(Math.random()*4)];
}
function shuffle(a){
  for (let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]]= [a[j],a[i]];
  }
}

// ---------- misc ----------
function updateScore(){ scoreValue.textContent = score; }

function stopAll(){
  if (animTimer) { clearInterval(animTimer); animTimer = null; }
  if (ghostTimer) { clearInterval(ghostTimer); ghostTimer = null; }
  playing = false;
}

function resetView(){
  stopAll();
  if (currentGrid) {
    ghosts = [];
    pacmanPos = null;
    currentPath = [];
    drawGrid(currentGrid);
    score = 0;
    updateScore();
  }
}
