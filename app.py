import os

from flask import Flask, jsonify, render_template, request

from excel_reader import ExcelError, read_vocab

ALLOWED_EXT = {"xlsx", "xls"}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024 
app.config["JSON_AS_ASCII"] = False
app.json.ensure_ascii = False 


def _error(message, status=400):
    return jsonify({"ok": False, "error": message}), status


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/upload", methods=["POST"])
def upload():
    file = request.files.get("file")
    if file is None or not file.filename:
        return _error("Chưa chọn file Excel.")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXT:
        return _error("Chỉ hỗ trợ file .xlsx hoặc .xls.")
    try:
        items = read_vocab(file.read(), file.filename, shuffle=True)
    except ExcelError as e:
        return _error(str(e))
    except Exception:
        app.logger.exception("Lỗi không mong đợi khi đọc file")
        return _error("Có lỗi khi xử lý file.", 500)
    return jsonify({"ok": True, "total": len(items), "items": items})


@app.errorhandler(413)
def too_large(_):
    return _error("File quá lớn (tối đa 5MB).", 413)


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG", "1") == "1")
