"""Đọc file Excel từ vựng, làm sạch dữ liệu và trộn thứ tự."""
import random
from io import BytesIO

import pandas as pd

WORD_NAMES = {"word", "words", "từ", "tu", "từ vựng", "tu vung", "vocab", "vocabulary"}
MEANING_NAMES = {"meaning", "meanings", "nghĩa", "nghia", "nghĩa của từ", "definition"}


class ExcelError(Exception):
    """Lỗi có thông báo thân thiện để trả về cho người dùng."""


def _norm(value):
    return str(value).strip().lower() if value is not None else ""


def _clean(value):
    """Ép về str, bỏ NaN và khoảng trắng thừa."""
    if value is None or pd.isna(value):
        return ""
    return " ".join(str(value).split())


def _read_frame(file_bytes, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    engine = "xlrd" if ext == "xls" else "openpyxl"
    try:
        # header=None: tự xử lý dòng tiêu đề để không mất dữ liệu dòng đầu
        return pd.read_excel(BytesIO(file_bytes), header=None, dtype=object, engine=engine)
    except ImportError as e:
        raise ExcelError("Thiếu thư viện đọc file .xls (cài: pip install xlrd).") from e
    except Exception as e:
        raise ExcelError("Không đọc được file. Hãy kiểm tra đây là file Excel hợp lệ.") from e


def _locate_columns(df):
    """Trả về (cột từ, cột nghĩa, có_tiêu_đề)."""
    header = [_norm(v) for v in df.iloc[0].tolist()]
    word_col = next((i for i, h in enumerate(header) if h in WORD_NAMES), None)
    meaning_col = next((i for i, h in enumerate(header) if h in MEANING_NAMES), None)
    if word_col is not None and meaning_col is not None and word_col != meaning_col:
        return word_col, meaning_col, True
    return 0, 1, False


def read_vocab(file_bytes, filename, shuffle=True):
    """Đọc file Excel, trả về list [{'word': ..., 'meaning': ...}]."""
    df = _read_frame(file_bytes, filename)
    df = df.dropna(how="all")
    if df.empty:
        raise ExcelError("File Excel rỗng.")
    if df.shape[1] < 2:
        raise ExcelError("File cần ít nhất 2 cột: Từ và Nghĩa.")

    df = df.reset_index(drop=True)
    word_col, meaning_col, has_header = _locate_columns(df)
    if has_header:
        df = df.iloc[1:]

    items, seen = [], set()
    for _, row in df.iterrows():
        word = _clean(row.iloc[word_col])
        meaning = _clean(row.iloc[meaning_col])
        if not word or not meaning:
            continue
        key = (word.lower(), meaning.lower())
        if key in seen:
            continue
        seen.add(key)
        items.append({"word": word, "meaning": meaning})

    if not items:
        raise ExcelError("Không tìm thấy cặp Từ - Nghĩa hợp lệ nào trong file.")
    if shuffle:
        random.shuffle(items)
    return items
