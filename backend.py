from flask import Flask, jsonify, request
from flask_cors import CORS
import sqlite3
import os
from collections import deque
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

DATABASE_FILE = 'mazes.db'

def get_db():
    conn = sqlite3.connect(DATABASE_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def bfs_solver(grid):
    if not grid: return None, None
    rows, cols = len(grid), len(grid[0])
    start, goal = None, None
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 'P': start = (r, c)
            elif grid[r][c] == 'F': goal = (r, c)
    if not start:
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] != '#':
                    start = (r, c)
                    break
            if start: break
    if not start or not goal: return None, None
    queue = deque([(start, [start])])
    visited = {start}
    while queue:
        (r, c), path = queue.popleft()
        if (r, c) == goal: return path, list(visited)
        for dr, dc in [(0, 1), (0, -1), (1, 0), (-1, 0)]:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] != '#' and (nr, nc) not in visited:
                visited.add((nr, nc))
                queue.append(((nr, nc), path + [(nr, nc)]))
    return None, list(visited)

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({"status": "ok"})

@app.route('/api/register', methods=['POST'])
def register_user():
    data = request.get_json()
    if not data or not data.get('username') or not data.get('password'):
        return jsonify({"error": "Username and password are required."} ), 400
    username = data['username']
    password = data['password']
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."} ), 400
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE username = ?", (username,))
    if cursor.fetchone():
        conn.close()
        return jsonify({"error": "Username already exists."} ), 409
    password_hash = generate_password_hash(password)
    try:
        cursor.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", (username, password_hash))
        conn.commit()
    except sqlite3.Error as e:
        conn.close()
        print(f"Error in /api/register: {e}")
        return jsonify({"error": "Database error during registration."} ), 500
    finally:
        conn.close()
    return jsonify({"message": "User registered successfully."} ), 201

@app.route('/api/login', methods=['POST'])
def login_user():
    data = request.get_json()
    if not data or not data.get('username') or not data.get('password'):
        return jsonify({"error": "Username and password are required."} ), 400
    username = data['username']
    password = data['password']
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username, password_hash FROM users WHERE username = ?", (username,))
    user = cursor.fetchone()
    conn.close()
    if user and check_password_hash(user['password_hash'], password):
        return jsonify({"message": "Login successful.", "user": {"id": user['id'], "username": user['username']}})
    else:
        return jsonify({"error": "Invalid username or password."} ), 401

@app.route('/api/logout', methods=['POST'])
def logout_user():
    return jsonify({"message": "Logout successful."} )

@app.route('/api/score', methods=['POST'])
def submit_score():
    data = request.get_json()
    if not data or not all(k in data for k in ['user_id', 'maze_name', 'score']):
        return jsonify({"error": "Missing user_id, maze_name, or score."} ), 400
    user_id, maze_name, score = data['user_id'], data['maze_name'], data['score']
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("SELECT high_score FROM user_progress WHERE user_id = ? AND maze_id = ?", (user_id, maze_id))
        existing = cursor.fetchone()
        if existing:
            if score > existing['high_score']:
                cursor.execute("UPDATE user_progress SET high_score = ?, completed_at = CURRENT_TIMESTAMP WHERE user_id = ? AND maze_id = ?", (score, user_id, maze_id))
                conn.commit()
                message = "High score updated successfully."
            else:
                message = "Score is not a new high score."
        else:
            cursor.execute("INSERT INTO user_progress (user_id, maze_id, high_score) VALUES (?, ?, ?)", (user_id, maze_id, score))
            conn.commit()
            message = "Score submitted successfully."
        conn.close()
        return jsonify({"message": message})
    except Exception as e:
        conn.close()
        print(f"Error in /api/score: {e}")
        return jsonify({"error": "Database error while submitting score."} ), 500

@app.route('/api/maze/<string:maze_name>/rate', methods=['POST'])
def rate_maze(maze_name):
    data = request.get_json()
    if not data or not all(k in data for k in ['user_id', 'rating']):
        return jsonify({"error": "Missing user_id or rating."} ), 400
    user_id, rating = data['user_id'], data['rating']
    if not (1 <= rating <= 5):
        return jsonify({"error": "Rating must be between 1 and 5."} ), 400
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("SELECT id FROM ratings WHERE user_id = ? AND maze_id = ?", (user_id, maze_id))
        if cursor.fetchone():
            cursor.execute("UPDATE ratings SET rating = ?, rated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND maze_id = ?", (rating, user_id, maze_id))
            message = "Rating updated successfully."
        else:
            cursor.execute("INSERT INTO ratings (user_id, maze_id, rating) VALUES (?, ?, ?)", (user_id, maze_id, rating))
            message = "Rating submitted successfully."
        conn.commit()
        conn.close()
        return jsonify({"message": message})
    except Exception as e:
        conn.close()
        print(f"Error in /api/maze/{maze_name}/rate: {e}")
        return jsonify({"error": "Database error while submitting rating."} ), 500

@app.route('/api/mazes', methods=['GET'])
def get_maze_list():
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM mazes ORDER BY name")
        mazes = [row['name'] for row in cursor.fetchall()]
        conn.close()
        return jsonify({"mazes": mazes})
    except Exception as e:
        print(f"Error in /api/mazes: {e}")
        return jsonify({"error": "Could not retrieve maze list from database."} ), 500

@app.route('/api/maze/<string:name>', methods=['GET'])
def get_maze(name):
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT grid FROM mazes WHERE name = ?", (name,))
        row = cursor.fetchone()
        conn.close()
        if row:
            return jsonify({"name": name, "grid": row['grid'].strip().split('\n')})
        else:
            return jsonify({"error": "Maze not found"} ), 404
    except Exception as e:
        print(f"Error in /api/maze/{name}: {e}")
        return jsonify({"error": "Could not retrieve maze from database."} ), 500

@app.route('/api/solve/<string:name>', methods=['GET'])
def solve_maze(name):
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT grid FROM mazes WHERE name = ?", (name,))
        row = cursor.fetchone()
        conn.close()
        if not row: return jsonify({"error": "Maze not found"} ), 404
        grid_array = row['grid'].strip().split('\n')
        path, visited = bfs_solver(grid_array)
        if path:
            return jsonify({"path": path, "visited": visited})
        else:
            return jsonify({"error": "Cannot solve", "visited": visited} ), 400
    except Exception as e:
        print(f"Error in /api/solve/{name}: {e}")
        return jsonify({"error": "An internal error occurred during solving."} ), 500

@app.route('/api/leaderboard/<string:maze_name>', methods=['GET'])
def get_leaderboard(maze_name):
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("SELECT u.username, up.high_score FROM user_progress up JOIN users u ON up.user_id = u.id WHERE up.maze_id = ? ORDER BY up.high_score DESC LIMIT 10", (maze_id,))
        leaderboard_data = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return jsonify({"leaderboard": leaderboard_data})
    except Exception as e:
        conn.close()
        print(f"Error in /api/leaderboard/{maze_name}: {e}")
        return jsonify({"error": "An internal error occurred."} ), 500

@app.route('/api/maze/<string:maze_name>/ratings', methods=['GET'])
def get_maze_ratings(maze_name):
    try:
        user_id = request.args.get('user_id', type=int)
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("SELECT AVG(rating) AS average_rating, COUNT(rating) AS total_ratings FROM ratings WHERE maze_id = ?", (maze_id,))
        avg_ratings = cursor.fetchone()
        response_data = {"average_rating": avg_ratings['average_rating'] or 0, "total_ratings": avg_ratings['total_ratings']}
        if user_id:
            cursor.execute("SELECT rating FROM ratings WHERE user_id = ? AND maze_id = ?", (user_id, maze_id))
            user_rating = cursor.fetchone()
            response_data['user_rating'] = user_rating['rating'] if user_rating else 0
        conn.close()
        return jsonify(response_data)
    except Exception as e:
        conn.close()
        print(f"Error in /api/maze/{maze_name}/ratings: {e}")
        return jsonify({"error": "An internal error occurred."} ), 500

@app.route('/api/maze/<string:maze_name>/comment', methods=['POST'])
def post_comment(maze_name):
    data = request.get_json()
    if not data or not all(k in data for k in ['user_id', 'comment_text']):
        return jsonify({"error": "Missing user_id or comment_text."} ), 400
    user_id = data['user_id']
    comment_text = data['comment_text'].strip()
    if not comment_text:
        return jsonify({"error": "Comment cannot be empty."} ), 400
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("INSERT INTO comments (user_id, maze_id, comment_text) VALUES (?, ?, ?)", (user_id, maze_id, comment_text))
        conn.commit()
        conn.close()
        return jsonify({"message": "Comment submitted successfully."} ), 201
    except Exception as e:
        conn.close()
        print(f"Error in /api/maze/{maze_name}/comment: {e}")
        return jsonify({"error": "Database error during submitting comment."} ), 500

@app.route('/api/maze/<string:maze_name>/comments', methods=['GET'])
def get_comments(maze_name):
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM mazes WHERE name = ?", (maze_name,))
        maze = cursor.fetchone()
        if not maze:
            conn.close()
            return jsonify({"error": "Maze not found."} ), 404
        maze_id = maze['id']
        cursor.execute("SELECT u.username, c.comment_text, c.created_at FROM comments c JOIN users u ON c.user_id = u.id WHERE c.maze_id = ? ORDER BY c.created_at DESC", (maze_id,))
        comments_data = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return jsonify({"comments": comments_data})
    except Exception as e:
        conn.close()
        print(f"Error in /api/maze/{maze_name}/comments: {e}")
        return jsonify({"error": "An internal error occurred while fetching comments."} ), 500


if __name__ == '__main__':
    print("Starting full backend server...")
    app.run(port=8080, debug=True, use_reloader=False)