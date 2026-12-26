import io
import json
import sys
import traceback


def run(code, stdin=""):
    """Execute user Python code and return a JSON result string."""
    out = io.StringIO()
    err = io.StringIO()
    saved = (sys.stdout, sys.stderr, sys.stdin)
    sys.stdout, sys.stderr, sys.stdin = out, err, io.StringIO(stdin)
    exit_code = 0
    try:
        exec(compile(code, "<main>", "exec"), {"__name__": "__main__"})
    except SystemExit as e:
        if e.code is None:
            exit_code = 0
        elif isinstance(e.code, int):
            exit_code = e.code
        else:
            err.write(str(e.code) + "\n")
            exit_code = 1
    except BaseException:
        traceback.print_exc()
        exit_code = 1
    finally:
        sys.stdout, sys.stderr, sys.stdin = saved
    return json.dumps({
        "stdout": out.getvalue(),
        "stderr": err.getvalue(),
        "exitCode": exit_code,
        "timedOut": False,
    })
