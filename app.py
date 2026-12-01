
from flask import Flask, request, jsonify
from datetime import date
import os
import requests

app = Flask(__name__)

KEYS_URL = os.environ.get("KEYS_URL", "")

@app.route("/api/activate", methods=["POST"])
def activate():
    data = request.get_json(silent=True) or {}
    key = str(data.get("key", "")).strip()

    if not key:
        return jsonify(ok=False, message="Chua nhap KEY"), 400

    try:
        response = requests.get(KEYS_URL, timeout=15)
        response.raise_for_status()
        data = response.json()

        for item in data.get("keys", []):
            if item.get("key") == key:
                if item.get("active") is not True:
                    return jsonify(ok=False, message="KEY da bi khoa"), 403

                expiry = date.fromisoformat(item["expires"])
                if date.today() > expiry:
                    return jsonify(ok=False, message="KEY da het han"), 403

                return jsonify(ok=True, message="KEY hop le")

        return jsonify(ok=False, message="KEY khong ton tai"), 403

   
    except Exception as error:
        print("ACTIVATE ERROR:", repr(error), flush=True)
        return jsonify(ok=False, message=str(error)), 500

if __name__ == "__main__":
    app.run()
