import argparse
import json
import sys
import requests


def main():
    parser = argparse.ArgumentParser(description="Train ML role model with labeled resume–JD samples")
    parser.add_argument("--role", required=True, help="Role name, e.g., software_engineer")
    parser.add_argument("--file", required=True, help="Path to JSON file with samples list")
    parser.add_argument("--host", default="http://localhost:8000", help="ML service base URL")
    args = parser.parse_args()

    try:
        with open(args.file, "r", encoding="utf-8") as f:
            samples = json.load(f)
    except Exception as e:
        print(f"Failed to load samples file: {e}")
        sys.exit(1)

    if not isinstance(samples, list) or len(samples) < 5:
        print("Samples must be a list with at least 5 labeled items.")
        sys.exit(1)

    payload = {"role": args.role, "samples": samples}
    url = f"{args.host}/train"
    try:
        resp = requests.post(url, json=payload, timeout=60)
        resp.raise_for_status()
        print("Training response:", resp.json())
    except requests.HTTPError as he:
        print("HTTP error:", he.response.text if he.response is not None else str(he))
        sys.exit(1)
    except Exception as e:
        print("Failed to call training endpoint:", e)
        sys.exit(1)


if __name__ == "__main__":
    main()


