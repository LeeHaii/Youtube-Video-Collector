import argparse
import copy
import csv
import hashlib
import io
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import uuid
from dataclasses import asdict
from dataclasses import dataclass, field, replace
from collections import OrderedDict
from fractions import Fraction
from functools import lru_cache
from importlib import metadata
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

# Support dynamic module imports used by tests as well as the frozen executable.
if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from downloader_quality import (QualityPolicy, QualityUnavailable, VideoQualityState,
                                PROTOCOL_VERSION, SUPPORTED_QUALITIES, candidates,
                                format_selector, source_identity, numeric)
from downloader_output import OutputTransaction, OutputConflict, RunLock, atomic_json, file_hash, metadata_directory
import downloader_control
from downloader_control import OperationControl, DownloadCanceled
from yt_dlp import YoutubeDL
from yt_dlp.version import __version__ as YT_DLP_VERSION


def configure_output_stream(stream):
    """Make piped Electron logs UTF-8 and immediately visible line by line."""
    if stream is None:
        return stream
    try:
        stream.reconfigure(encoding="utf-8", line_buffering=True, write_through=True)
        return stream
    except (AttributeError, ValueError):
        buffer = getattr(stream, "buffer", None)
        if buffer is None:
            return stream
        return io.TextIOWrapper(
            buffer,
            encoding="utf-8",
            line_buffering=True,
            write_through=True,
        )


# A PyInstaller child process writes to a pipe, which is block-buffered by default.
sys.stdout = configure_output_stream(sys.stdout)
sys.stderr = configure_output_stream(sys.stderr)


CLIP_DURATION = 5.0
MAX_CLIP_ATTEMPTS = 4

EXIT_SUCCESS = 0
EXIT_FATAL = 1
EXIT_PARTIAL_FAILURE = 2
EXIT_CANCELED = 3

ERROR_FORBIDDEN = "FORBIDDEN"
ERROR_RATE_LIMIT = "RATE_LIMIT"
ERROR_AGE_RESTRICTION = "AGE_RESTRICTION"
ERROR_AUTHENTICATION = "AUTHENTICATION"
ERROR_UNAVAILABLE = "UNAVAILABLE"
ERROR_FORMAT = "FORMAT"
ERROR_GENERIC = "ERROR"
ERROR_QUALITY = "QUALITY_UNAVAILABLE"
ERROR_VALIDATION = "VALIDATION_FAILED"
ERROR_CONFLICT = "OUTPUT_CONFLICT"

ERROR_HEADERS = {
    ERROR_QUALITY: "QUALITY_UNAVAILABLE_ERRORS",
    ERROR_VALIDATION: "VALIDATION_FAILED_ERRORS",
    ERROR_CONFLICT: "OUTPUT_CONFLICT_ERRORS",
    ERROR_FORBIDDEN: "FORBIDDEN_ERRORS",
    ERROR_RATE_LIMIT: "RATE_LIMIT_ERRORS",
    ERROR_AGE_RESTRICTION: "AGE_RESTRICTION_ERRORS",
    ERROR_AUTHENTICATION: "AUTHENTICATION_ERRORS",
    ERROR_UNAVAILABLE: "UNAVAILABLE_ERRORS",
    ERROR_FORMAT: "FORMAT_ERRORS",
    ERROR_GENERIC: "OTHER_ERRORS",
}

RETRYABLE_ERRORS = {
    ERROR_FORBIDDEN,
    ERROR_RATE_LIMIT,
    ERROR_AUTHENTICATION,
    ERROR_FORMAT,
    ERROR_GENERIC,
}

DEFAULT_FORMAT = "bestvideo*+bestaudio/bestvideo*/best"
SUPPORTED_HEIGHTS = (360, 480, 720, 1080, 1440, 2160)


@dataclass(frozen=True)
class DownloadProfile:
    name: str
    player_clients: Tuple[str, ...] = ()
    format_selector: object = DEFAULT_FORMAT
    max_height: Optional[int] = None


DOWNLOAD_PROFILES = (
    DownloadProfile("standard"),
    # web_safari exposes HLS formats that currently do not require a GVS PO token.
    DownloadProfile("safari-hls", ("web_safari",)),
    # Last-resort token-free path for videos that allow embedded playback.
    DownloadProfile("embedded", ("web_embedded",)),
)


def profiles_for_resolution(max_height: Optional[int] = None) -> Tuple[DownloadProfile, ...]:
    if max_height is None:
        return DOWNLOAD_PROFILES
    if type(max_height) is not int or max_height not in SUPPORTED_QUALITIES:
        raise ValueError(f"Unsupported maximum video height: {max_height}")
    selector = format_selector(QualityPolicy(144, max_height), require_audio=False)
    return tuple(
        replace(profile, format_selector=selector, max_height=max_height)
        for profile in DOWNLOAD_PROFILES
    )


@dataclass
class ClipOutcome:
    status: str
    message: str = ""
    attempts: int = 1
    record: dict = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return self.status == "OK"


@dataclass
class ProcessingSummary:
    total: int
    succeeded: int = 0
    canceled: bool = False
    errors: Dict[str, Dict[str, List[float]]] = field(default_factory=dict)

    @property
    def failed(self) -> int:
        return sum(
            len(timestamps)
            for urls in self.errors.values()
            for timestamps in urls.values()
        )

    @property
    def processed(self) -> int:
        return self.succeeded + self.failed

    def add_failure(self, category: str, url: str, timestamp: float) -> None:
        urls = self.errors.setdefault(category, {})
        urls.setdefault(url, []).append(timestamp)

    def count(self, category: str) -> int:
        return sum(len(timestamps) for timestamps in self.errors.get(category, {}).values())

    def payload(self) -> Dict[str, object]:
        return {
            "schemaVersion": PROTOCOL_VERSION,
            "qualityUnavailable": self.count(ERROR_QUALITY),
            "validationFailed": self.count(ERROR_VALIDATION),
            "outputConflict": self.count(ERROR_CONFLICT),
            "degraded": 0,
            "notProcessed": self.total - self.processed,
            "total": self.total,
            "processed": self.processed,
            "succeeded": self.succeeded,
            "failed": self.failed,
            "canceled": self.canceled,
            "forbidden": self.count(ERROR_FORBIDDEN),
            "rateLimited": self.count(ERROR_RATE_LIMIT),
            "ageRestricted": self.count(ERROR_AGE_RESTRICTION),
            "authentication": self.count(ERROR_AUTHENTICATION),
            "unavailable": self.count(ERROR_UNAVAILABLE),
            "format": self.count(ERROR_FORMAT),
            "other": self.count(ERROR_GENERIC),
        }

    def exit_code(self) -> int:
        if self.canceled:
            return EXIT_CANCELED
        if self.failed:
            return EXIT_PARTIAL_FAILURE
        return EXIT_SUCCESS


def clean_youtube_url(url: str) -> str:
    return source_identity(url)


def parse_input_csv(csv_path: str):
    rows = []

    def convert_timestamp(timestamp: str) -> float:
        parts = timestamp.split(".")
        if len(parts) == 2:
            return int(parts[0]) * 60 + int(parts[1])
        if len(parts) == 3:
            return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        return float(timestamp)

    with open(csv_path, newline="", encoding="utf-8-sig") as csv_file:
        reader = csv.reader(csv_file)
        for row in reader:
            if not any(cell.strip() for cell in row):
                rows.append([])
                continue

            pairs = []
            for index in range(0, len(row), 2):
                if index + 1 >= len(row):
                    continue

                url = row[index].strip()
                timestamps_raw = row[index + 1].strip()
                if not url or not timestamps_raw:
                    continue

                timestamps = [
                    convert_timestamp(value.strip())
                    for value in timestamps_raw.split(";")
                    if value.strip()
                ]
                if timestamps:
                    pairs.append((clean_youtube_url(url), timestamps))
            rows.append(pairs)

    return rows


def sanitize_diagnostic(message: str) -> str:
    # Signed googlevideo URLs contain IP/session data; retain the host but redact queries.
    message = re.sub(r"(https?://[^\s?]+)\?[^\s]+", r"\1?<redacted>", str(message))
    message = re.sub(r"(?i)(authorization|cookie|set-cookie|po_token|token)[\"']?\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\r\n|,}]+)", r"\1=<redacted>", str(message))
    message = re.sub(r"(/videoplayback)\?[^\s]+", r"\1?<redacted>", message)
    return " ".join(message.replace("\r", " ").replace("\n", " ").split())[:800]


def classify_error(message: str) -> str:
    error = str(message).lower()

    if "429" in error or "too many requests" in error or "rate limit" in error:
        return ERROR_RATE_LIMIT
    if (
        "3436169992" in error
        or "0xccc fcb08".replace(" ", "") in error
        or "http error 403" in error
        or "403 forbidden" in error
        or "server returned 403" in error
        or "access denied" in error
    ):
        return ERROR_FORBIDDEN
    if "age-restricted" in error or "confirm your age" in error or "inappropriate for some users" in error:
        return ERROR_AGE_RESTRICTION
    if (
        "sign in to confirm" in error
        or "not a bot" in error
        or "login required" in error
        or "authentication" in error
        or "cookies" in error
    ):
        return ERROR_AUTHENTICATION
    if "requested format is not available" in error or "no video formats" in error:
        return ERROR_FORMAT
    if (
        "video unavailable" in error
        or "this video is unavailable" in error
        or "private video" in error
        or "has been removed" in error
    ):
        return ERROR_UNAVAILABLE
    return ERROR_GENERIC


class DownloaderLogger:
    def __init__(self, log_callback: Callable[[str], None]):
        self.log_callback = log_callback
        self.messages: List[str] = []

    def clear(self) -> None:
        self.messages.clear()

    def _record(self, level: str, message: str) -> None:
        clean = sanitize_diagnostic(message)
        if not clean:
            return
        self.messages.append(clean)
        self.messages = self.messages[-20:]
        if level in ("warning", "error"):
            icon = "⚠️" if level == "warning" else "❌"
            self.log_callback(f"      {icon} yt-dlp: {clean}\n")

    def debug(self, message: str) -> None:
        # yt-dlp routes normal informational messages through debug when a logger is used.
        if str(message).startswith("[debug]"):
            self._record("debug", message)

    def info(self, message: str) -> None:
        self._record("info", message)

    def warning(self, message: str) -> None:
        self._record("warning", message)

    def error(self, message: str) -> None:
        self._record("error", message)

    def recent_text(self) -> str:
        return " | ".join(self.messages[-8:])


def _parse_version_tuple(output: str) -> Tuple[int, ...]:
    match = re.search(r"(\d+)(?:\.(\d+))?(?:\.(\d+))?", output)
    if not match:
        return ()
    return tuple(int(part or 0) for part in match.groups())


def _runtime_version(executable: Path) -> Tuple[Tuple[int, ...], str]:
    creation_flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        result = subprocess.run(
            [str(executable), "--version"],
            capture_output=True,
            text=True,
            timeout=10,
            creationflags=creation_flags,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return (), ""
    lines = (result.stdout or result.stderr or "").strip().splitlines()
    output = lines[0] if lines else ""
    return _parse_version_tuple(output), output


def _unique_existing_paths(paths) -> List[Path]:
    result = []
    seen = set()
    for value in paths:
        if not value:
            continue
        path = Path(value)
        key = str(path).lower()
        if key not in seen and path.is_file():
            seen.add(key)
            result.append(path)
    return result


def app_data_directory() -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / "YoutubeVideoCollector"
    return Path.home() / ".youtube-video-collector"


def _download_portable_node(log_callback: Callable[[str], None]) -> Optional[Path]:
    if os.name != "nt" or os.environ.get("YVC_DISABLE_RUNTIME_DOWNLOAD") == "1":
        return None

    node_directory = app_data_directory() / "Node22"
    node_executable = node_directory / "node.exe"
    if node_executable.is_file():
        version, _ = _runtime_version(node_executable)
        if version >= (22, 0):
            return node_executable

    base_url = "https://nodejs.org/download/release/latest-v22.x"
    download_path = node_directory / "node.exe.download"
    try:
        node_directory.mkdir(parents=True, exist_ok=True)
        log_callback("🌐 No supported JS runtime found; downloading portable Node.js 22 LTS (~90 MB, one time)...\n")

        with urllib.request.urlopen(f"{base_url}/SHASUMS256.txt", timeout=30) as response:
            checksums = response.read().decode("utf-8")
        expected_hash = None
        for line in checksums.splitlines():
            if line.strip().endswith("win-x64/node.exe"):
                expected_hash = line.split()[0].lower()
                break
        if not expected_hash:
            raise RuntimeError("Node.js checksum was not published")

        digest = hashlib.sha256()
        with urllib.request.urlopen(f"{base_url}/win-x64/node.exe", timeout=120) as response:
            with open(download_path, "wb") as output_file:
                while True:
                    chunk = response.read(1024 * 1024)
                    if not chunk:
                        break
                    output_file.write(chunk)
                    digest.update(chunk)

        if digest.hexdigest().lower() != expected_hash:
            raise RuntimeError("Node.js checksum verification failed")

        os.replace(download_path, node_executable)
        version, output = _runtime_version(node_executable)
        if version < (22, 0):
            raise RuntimeError(f"Downloaded unsupported Node.js runtime: {output or 'unknown'}")
        log_callback(f"✅ Portable JS runtime installed: {output}\n")
        return node_executable
    except Exception as error:
        try:
            download_path.unlink(missing_ok=True)
        except OSError:
            pass
        log_callback(f"⚠️ Could not install the optional JS runtime: {sanitize_diagnostic(error)}\n")
        return None


def find_js_runtime(log_callback: Callable[[str], None] = print) -> Optional[Dict[str, object]]:
    local_data = app_data_directory()
    deno_candidates = _unique_existing_paths(
        [
            shutil.which("deno"),
            local_data / "Deno" / "deno.exe",
            Path(os.environ.get("USERPROFILE", "")) / ".deno" / "bin" / "deno.exe",
        ]
    )
    for executable in deno_candidates:
        version, output = _runtime_version(executable)
        if version >= (2, 3):
            return {"name": "deno", "path": executable, "version": output}

    node_candidates = _unique_existing_paths(
        [
            shutil.which("node"),
            local_data / "Node22" / "node.exe",
            Path("C:/Program Files/nodejs/node.exe"),
            Path("C:/Program Files (x86)/nodejs/node.exe"),
        ]
    )
    for executable in node_candidates:
        version, output = _runtime_version(executable)
        if version >= (22, 0):
            return {"name": "node", "path": executable, "version": output}

    downloaded = _download_portable_node(log_callback)
    if downloaded:
        _, output = _runtime_version(downloaded)
        return {"name": "node", "path": downloaded, "version": output}
    return None


def ejs_version() -> Optional[str]:
    try:
        return metadata.version("yt-dlp-ejs")
    except metadata.PackageNotFoundError:
        try:
            __import__("yt_dlp_ejs")
            return "bundled"
        except ImportError:
            return None


def find_ffmpeg_exe() -> Optional[Path]:
    if getattr(sys, "frozen", False):
        bundled = Path(getattr(sys, "_MEIPASS", ".")) / "ffmpeg" / "bin" / "ffmpeg.exe"
        if bundled.exists():
            return bundled

    local_app_data = Path(os.environ.get("LOCALAPPDATA", ""))
    candidates = [
        local_app_data / "Microsoft" / "WinGet" / "Packages",
        local_app_data / "Programs" / "Gyan",
        Path("C:/Program Files/Gyan"),
        app_data_directory() / "FFmpeg",
    ]
    for base in candidates:
        if base.exists():
            found = next(base.rglob("ffmpeg.exe"), None)
            if found:
                return found

    executable = shutil.which("ffmpeg")
    return Path(executable) if executable else None


class EncodingError(RuntimeError):
    """A local encoding/prerequisite failure that changing delivery cannot fix."""


def find_ffprobe_exe(ffmpeg_executable: Path) -> Optional[Path]:
    sibling = ffmpeg_executable.with_name("ffprobe.exe" if os.name == "nt" else "ffprobe")
    if sibling.is_file():
        return sibling
    executable = shutil.which("ffprobe")
    return Path(executable) if executable else None


def media_command(arguments: List[str], timeout: float = 30) -> subprocess.CompletedProcess:
    return downloader_control.run_media(arguments, timeout)



@lru_cache(maxsize=8)
def check_encoding_tools(ffmpeg_executable: Path) -> Path:
    ffprobe = find_ffprobe_exe(ffmpeg_executable)
    if ffprobe is None:
        raise EncodingError("ffprobe not found. Install the full FFmpeg distribution (ffmpeg and ffprobe).")
    try:
        probe_version = media_command([str(ffprobe), "-version"], timeout=10)
        if probe_version.returncode:
            raise EncodingError("ffprobe cannot run. Install ffmpeg and ffprobe from the same complete build.")
    except (OSError, subprocess.SubprocessError) as error:
        raise EncodingError(f"Cannot run ffprobe: {sanitize_diagnostic(error)}") from error
    for option, required in (("-encoders", ("libx264", "aac")),
                             ("-filters", ("zscale", "tonemap", "sidedata"))):
        try:
            result = media_command([str(ffmpeg_executable), "-hide_banner", option])
        except (OSError, subprocess.SubprocessError) as error:
            raise EncodingError(f"Cannot check FFmpeg capabilities: {sanitize_diagnostic(error)}") from error
        names = {line.split()[1] for line in result.stdout.splitlines() if len(line.split()) >= 2}
        missing = set(required) - names
        if result.returncode or missing:
            raise EncodingError(f"Install a full FFmpeg build with: {', '.join(sorted(missing or required))}.")
    return ffprobe


def frame_rate(value) -> float:
    try:
        rate = float(Fraction(str(value)))
        return rate if 0 < rate < 1000 else 0
    except (ValueError, TypeError, ZeroDivisionError):
        return 0


def probe_media(ffprobe: Path, source: str, *, headers=None, cookies=None, local=False) -> dict:
    arguments = [str(ffprobe), "-v", "error"]
    if source.startswith(("http://", "https://")):
        arguments += ["-rw_timeout", "20000000", "-probesize", "2000000", "-analyzeduration", "2000000"]
        if headers:
            arguments += ["-headers", "".join(f"{key}: {value}\r\n" for key, value in headers.items())]
        if cookies:
            arguments += ["-cookies", cookies]
    arguments += ["-show_streams", "-show_format", "-of", "json", source]
    try:
        result = media_command(arguments)
        if result.returncode:
            raise RuntimeError(sanitize_diagnostic(result.stderr) or "ffprobe could not read the media")
        return json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError, RuntimeError) as error:
        if local:
            raise EncodingError(f"Output validation failed: {sanitize_diagnostic(error)}") from error
        # HTTP/access failures must remain eligible for the existing delivery fallbacks.
        raise RuntimeError(f"Source probe failed: {sanitize_diagnostic(error)}") from error


def selected_video(info: dict) -> Tuple[dict, bool]:
    selection = (info.get("requested_downloads") or [info])[0]
    formats = selection.get("requested_formats") or info.get("requested_formats") or [selection]
    video = next((fmt for fmt in formats if fmt.get("vcodec") != "none"), None)
    if video is None:
        raise EncodingError("Selected format has no video stream.")
    return {**info, **video}, any(fmt.get("acodec") not in (None, "none") for fmt in formats)


@dataclass(frozen=True)
class EncodingPolicy:
    width: int
    height: int
    fps: float
    dynamic_range: str
    has_audio: bool
    primaries: str = "bt2020"
    matrix: str = "bt2020nc"
    color_range: str = "limited"

    @property
    def hdr(self) -> bool:
        return self.dynamic_range in ("HLG", "PQ")


def copy_source_sample(ydl: YoutubeDL, video: dict, start: float, sample: Path) -> None:
    # Reprocess the cached extraction exactly as a real clip. yt-dlp prepares
    # the selected format's headers/cookies at this stage; a direct FD call skips it.
    overrides = {
        "force_keyframes_at_cuts": False,
        "outtmpl": {**ydl.params["outtmpl"], "default": str(sample.with_suffix(".%(ext)s"))},
        "download_ranges": lambda *_: [{"start_time": start, "end_time": start + 1}],
        "external_downloader_args": {"ffmpeg_i": ["-rw_timeout", "20000000"],
                                     "ffmpeg_o": ["-c", "copy", "-copyinkf", "-f", "mp4"]},
    }
    original = {key: ydl.params[key] for key in overrides}
    try:
        ydl.params.update(overrides)
        ydl.process_ie_result(copy.deepcopy(video), download=True)
        sample.with_suffix(".mp4").replace(sample)
    finally:
        ydl.params.update(original)


def probe_selected_source(video: dict, ffprobe: Path, headers, cookies: str, *,
                          ffmpeg_executable=None, cache_directory=None, start=0, ydl=None, selected_info=None) -> dict:
    try:
        return probe_media(ffprobe, video["url"], headers=headers, cookies=cookies)
    except RuntimeError as probe_error:
        if ffmpeg_executable is None or cache_directory is None or ydl is None:
            raise
        # Some CDN URLs reject a direct probe but permit FFmpeg's normal range
        # request. Copy a bounded sample through that input path, then probe locally.
        # No encoding, HDR guessing, full-video download, or source-policy change.
        Path(cache_directory).mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="source-probe-", dir=cache_directory) as directory:
            sample = Path(directory) / "source.mkv"
            try:
                copy_source_sample(ydl, {**(selected_info or video), "url": video["url"]}, start, sample)
                return probe_media(ffprobe, str(sample), local=True)
            except (OSError, subprocess.SubprocessError, RuntimeError) as sample_error:
                # Preserve the remote failure category for delivery retries.
                raise RuntimeError(f"{probe_error} | Source sample failed: {sanitize_diagnostic(sample_error)}") from sample_error


def resolve_encoding_policy(info: dict, ffprobe: Path, ydl: YoutubeDL, *,
                            ffmpeg_executable=None, cache_directory=None, start=0) -> EncodingPolicy:
    video, has_audio = selected_video(info)
    url = video.get("url")
    if not url:
        raise EncodingError("Selected stream lacks the URL needed to determine color and frame rate.")
    # Match YoutubeDL.dl(): extraction metadata can omit the global User-Agent
    # and other default headers until the actual download is prepared.
    headers = dict(ydl._calc_headers(video)) if ydl is not None else {
        **(info.get("http_headers") or {}), **(video.get("http_headers") or {})}
    cookies = ydl.cookiejar.get_cookies_for_url(url) if url.startswith(("http://", "https://")) else []
    cookie_text = "".join(f"{cookie.name}={cookie.value}; path={cookie.path}; domain={cookie.domain};\n"
                          for cookie in cookies)
    # yt-dlp fills missing dynamic_range with SDR, and VP9 profile 2 with HDR10.
    # Neither is proof of the actual transfer function (HLG can use either codec).
    data = probe_selected_source(video, ffprobe, headers, cookie_text, ffmpeg_executable=ffmpeg_executable,
                                 cache_directory=cache_directory, start=start, ydl=ydl, selected_info=info)
    stream = next((stream for stream in data.get("streams", []) if stream.get("codec_type") == "video"), None)
    if stream is None:
        raise EncodingError("Selected stream has no probeable video.")
    transfer = stream.get("color_transfer")
    dynamic = {"arib-std-b67": "HLG", "smpte2084": "PQ"}.get(transfer, "SDR")
    if transfer in (None, "unknown", "unspecified"):
        pix_fmt = stream.get("pix_fmt", "")
        high_depth = bool(re.search(r"(?:10|12|14|16|f32)", pix_fmt))
        if high_depth or not pix_fmt or str(video.get("dynamic_range") or "SDR").upper() != "SDR":
            raise EncodingError("Cannot determine source transfer characteristics; refusing to guess HDR color conversion.")
    width, height = stream.get("width"), stream.get("height")
    rotation = next((side.get('rotation') for side in stream.get('side_data_list', []) if 'rotation' in side),
                    stream.get('tags', {}).get('rotate', 0))
    try:
        if abs(float(rotation)) % 180 == 90:
            width, height = height, width
    except (TypeError, ValueError):
        raise EncodingError('Cannot determine source display rotation')
    fps = frame_rate(stream.get("avg_frame_rate")) or frame_rate(stream.get("r_frame_rate"))
    has_audio = has_audio or any(stream.get("codec_type") == "audio" for stream in data.get("streams", []))
    primaries = stream.get("color_primaries")
    matrix = stream.get("color_space")
    primaries = primaries if primaries not in (None, "unknown", "unspecified") else "bt2020"
    matrix = matrix if matrix not in (None, "unknown", "unspecified") else "bt2020nc"
    color_range = "full" if stream.get("color_range") == "pc" else "limited"
    if not width or not height or not fps:
        raise EncodingError("Cannot determine source dimensions or frame rate.")
    if width % 2 or height % 2:
        raise EncodingError("Source dimensions must be even for H.264 yuv420p; refusing to resize the selected source.")
    return EncodingPolicy(int(width), int(height), fps, dynamic, has_audio, primaries, matrix, color_range)


def encoding_arguments(policy: Optional[EncodingPolicy] = None) -> List[str]:
    arguments = ["-c:v", "libx264", "-profile:v", "high", "-preset", "veryfast", "-crf", "18",
                 "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-f", "mp4"]
    if policy and policy.hdr:
        hlg = policy.dynamic_range == "HLG"
        transfer = "arib-std-b67" if hlg else "smpte2084"
        # HLG at npl=100 blows out highlights and lifts midtones; npl=150 without desat
        # matched a libplacebo reference render best (SSIM ~0.98 on real YouTube HLG clips).
        npl, desat = (150, 0) if hlg else (100, 2)
        graph = (
            f"zscale=transferin={transfer}:primariesin={policy.primaries}:matrixin={policy.matrix}:"
            f"rangein={policy.color_range}:transfer=linear:npl={npl},format=gbrpf32le,"
            f"zscale=primaries=bt709,tonemap=tonemap=hable:desat={desat},"
            "zscale=transfer=bt709:matrix=bt709:range=limited,format=yuv420p,"
            "sidedata=mode=delete:type=MASTERING_DISPLAY_METADATA,"
            "sidedata=mode=delete:type=CONTENT_LIGHT_LEVEL"
        )
        arguments += ["-vf", graph, "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                      "-color_range", "tv"]
    return arguments


def validate_output(path: Path, policy: EncodingPolicy, duration: float, ffprobe: Path) -> None:
    data = probe_media(ffprobe, str(path), local=True)
    streams = data.get("streams", [])
    video = next((stream for stream in streams if stream.get("codec_type") == "video"), {})
    audio = next((stream for stream in streams if stream.get("codec_type") == "audio"), {})
    if "mp4" not in data.get("format", {}).get("format_name", "").split(","):
        raise EncodingError("Output validation failed: expected MP4 container.")
    if (video.get("codec_name"), video.get("profile"), video.get("pix_fmt")) != ("h264", "High", "yuv420p"):
        raise EncodingError("Output validation failed: expected 8-bit H.264 High / yuv420p.")
    if (video.get("width"), video.get("height")) != (policy.width, policy.height):
        raise EncodingError("Output validation failed: source dimensions changed.")
    fps = frame_rate(video.get("avg_frame_rate")) or frame_rate(video.get("r_frame_rate"))
    if abs(fps - policy.fps) > max(0.1, policy.fps * 0.01):
        raise EncodingError(f"Output validation failed: frame rate changed ({policy.fps:g} to {fps:g}).")
    if policy.has_audio and audio.get("codec_name") != "aac":
        raise EncodingError("Output validation failed: expected AAC audio.")
    tolerance = max(0.15, 2 / policy.fps)
    actual_duration = frame_rate(data.get("format", {}).get("duration"))
    if abs(actual_duration - duration) > tolerance:
        raise EncodingError(f"Output validation failed: expected {duration:g}s, got {actual_duration:g}s.")
    if policy.hdr:
        if any(video.get(field) != "bt709" for field in ("color_transfer", "color_primaries", "color_space")):
            raise EncodingError("Output validation failed: HDR was not converted/tagged as BT.709 SDR.")
        stale = ("Mastering display metadata", "Content light level metadata")
        if any(side.get("side_data_type") in stale for side in video.get("side_data_list", [])):
            raise EncodingError("Output validation failed: stale HDR metadata remains.")
    return data


def build_ydl_options(
    output_template: str,
    start: int,
    end: int,
    profile: DownloadProfile,
    ffmpeg_executable: Path,
    cache_directory: Path,
    request_sleep: float,
    logger: DownloaderLogger,
    js_runtime: Optional[Dict[str, object]],
) -> Dict[str, object]:
    options: Dict[str, object] = {
        "format": profile.format_selector,
        "outtmpl": output_template,
        "download_ranges": lambda info_dict, ydl: [
            {"start_time": start, "end_time": end}
        ],
        "force_keyframes_at_cuts": True,
        "merge_output_format": "mp4",
        "external_downloader_args": {"ffmpeg_o": encoding_arguments()},
        # A combined WebM input still needs an .mp4 suffix; this is stream-copy only.
        "postprocessors": [{"key": "FFmpegVideoRemuxer", "preferedformat": "mp4"}],
        "postprocessor_args": {"VideoRemuxer+ffmpeg_o": ["-movflags", "+faststart"]},
        "noplaylist": True,
        "quiet": True,
        "no_warnings": False,
        "noprogress": True,
        "logger": logger,
        "cachedir": str(cache_directory),
        "socket_timeout": 10,
        "sleep_interval_requests": request_sleep,
        "retries": 1,
        "extractor_retries": 1,
        "fragment_retries": 1,
        "file_access_retries": 3,
        "ffmpeg_location": str(ffmpeg_executable.parent),
    }

    if js_runtime:
        options["js_runtimes"] = {
            str(js_runtime["name"]): {"path": str(js_runtime["path"])}
        }
    if not ejs_version():
        # Authorized fallback for source/dev environments that have not packaged yt-dlp-ejs yet.
        options["remote_components"] = ["ejs:github", "ejs:npm"]
    if profile.player_clients:
        options["extractor_args"] = {
            "youtube": {"player_client": list(profile.player_clients)}
        }
    options["format_sort"] = ["res", "fps", "+hasaud"]
    options["format_sort_force"] = True
    if profile.max_height is not None:
        # Prefer the largest qualifying height, even when extractor quality ranks differ.
        options["format_sort"] = ["height", "+hasaud"]
        options["format_sort_force"] = True
    return options


class VideoDownloadSession:
    def __init__(
        self,
        url: str,
        profile: DownloadProfile,
        ffmpeg_executable: Path,
        cache_directory: Path,
        request_sleep: float,
        js_runtime: Optional[Dict[str, object]],
        log_callback: Callable[[str], None],
    ):
        self.url = url
        self.profile = profile
        self.log_callback = log_callback
        self.logger = DownloaderLogger(log_callback)
        self.options = build_ydl_options(
            "unused.%(ext)s",
            0,
            1,
            profile,
            ffmpeg_executable,
            cache_directory,
            request_sleep,
            self.logger,
            js_runtime,
        )
        self.ydl = YoutubeDL(self.options)
        original_urlopen = getattr(self.ydl, 'urlopen', None)
        def controlled_urlopen(request):
            control = downloader_control.ACTIVE
            if control:
                control.check()
                self.ydl.params['socket_timeout'] = min(10, max(0.1, control.deadline - time.monotonic()))
            response = original_urlopen(request)
            if control:
                control.check()
            return response
        if original_urlopen is not None:
            self.ydl.urlopen = controlled_urlopen
        self.info = None
        self.ffmpeg_executable = ffmpeg_executable
        self.cache_directory = cache_directory
        self.js_runtime = js_runtime
        self.ffprobe = None
        self.encoding_policy = None
        self.quality_policy = None
        self.inventory_info = None
        self.extracted_at = 0

    def discover(self, quality_policy):
        self.quality_policy = quality_policy
        # yt-dlp compiles params['format'] once in __init__; process_ie_result only reads format_selector.
        self.ydl.params['format'] = DEFAULT_FORMAT
        self.ydl.format_selector = self.ydl.build_format_selector(DEFAULT_FORMAT)
        self.ydl.params['format_sort'] = ['res', 'fps', '+hasaud']
        self.inventory_info = self.ydl.extract_info(self.url, download=False)
        self.extracted_at = time.monotonic()
        require_audio = 'youtube.com/' in source_identity(self.url)
        return candidates(self.inventory_info.get('formats', [self.inventory_info]), quality_policy,
                          require_audio=require_audio)

    def select(self, candidate, start):
        self.ydl.params['format'] = self.ydl.format_selector = format_selector(
            self.quality_policy, candidate['format_id'], require_audio='youtube.com/' in source_identity(self.url))
        raw = copy.deepcopy(self.inventory_info)
        for key in ('requested_downloads', 'requested_formats', 'url', 'format_id', 'format'):
            raw.pop(key, None)
        self.info = self.ydl.process_ie_result(raw, download=False)
        self.ffprobe = check_encoding_tools(self.ffmpeg_executable)
        self.encoding_policy = resolve_encoding_policy(self.info, self.ffprobe, self.ydl,
            ffmpeg_executable=self.ffmpeg_executable, cache_directory=self.cache_directory, start=start)
        self.quality_policy.check(self.encoding_policy.width, self.encoding_policy.height, self.encoding_policy.fps)
        self.ydl.params['external_downloader_args'] = {'ffmpeg_o': encoding_arguments(self.encoding_policy)}
        return self.encoding_policy

    def source_record(self):
        video, _ = selected_video(self.info)
        selection = (self.info.get('requested_downloads') or [self.info])[0]
        formats = selection.get('requested_formats') or [selection]
        output = next((stream for stream in (self.output_probe or {}).get('streams', []) if stream.get('codec_type') == 'video'), {})
        return {'profile': self.profile.name, 'formatId': self.info.get('format_id'),
                'formatIds': [fmt.get('format_id') for fmt in formats],
                'client': video.get('__yt_dlp_client') or video.get('client'),
                'protocol': video.get('protocol'), 'sourceCodec': video.get('vcodec'),
                'sourceBitrateKbps': video.get('vbr'), 'encoding': asdict(self.encoding_policy),
                'sourceId': self.info.get('id'), 'outputCodec': output.get('codec_name'),
                'outputPixelFormat': output.get('pix_fmt'),
                'outputFps': frame_rate(output.get('avg_frame_rate')),
                'tools': tool_versions(self.ffmpeg_executable),
                'jsRuntime': self.js_runtime.get('version') if self.js_runtime else None}

    def download(self, start: int, end: int, output_template: str) -> None:
        self.logger.clear()
        normalized_template = self.ydl.params.get("outtmpl")
        if isinstance(normalized_template, dict):
            normalized_template["default"] = output_template
        else:
            self.ydl.params["outtmpl"] = output_template
        self.ydl.params["download_ranges"] = lambda info_dict, ydl: [
            {"start_time": start, "end_time": end}
        ]
        if self.info is None:
            self.info = self.ydl.extract_info(self.url, download=False)
        if self.encoding_policy is None:
            self.ffprobe = check_encoding_tools(self.ffmpeg_executable)
            self.encoding_policy = resolve_encoding_policy(self.info, self.ffprobe, self.ydl,
                                                           ffmpeg_executable=self.ffmpeg_executable,
                                                           cache_directory=self.cache_directory, start=start)
            policy = self.encoding_policy
            if self.profile.max_height is not None and min(policy.width, policy.height) > self.profile.max_height:
                raise EncodingError("Probed source exceeds the selected maximum quality.")
            self.ydl.params["external_downloader_args"] = {"ffmpeg_o": encoding_arguments(policy)}
            self.log_callback(f"      Selected source: {policy.width}x{policy.height}, {policy.fps:g} fps, "
                              f"{policy.dynamic_range} ({self.profile.name})\n")
            self.log_callback(f"      Output: MP4, H.264 High, 8-bit {'SDR (tone mapped)' if policy.hdr else 'SDR'}, "
                              f"{policy.width}x{policy.height}, {policy.fps:g} fps\n")
            if policy.width * policy.height * policy.fps > 3840 * 2160 * 30:
                self.log_callback("      Compatibility note: retained frame rate can require a player supporting "
                                  "H.264 level 5.2 or higher.\n")
        self.ydl.process_ie_result(copy.deepcopy(self.info), download=True)
        output_path = Path(output_template.replace("%(ext)s", "mp4"))
        source_duration = self.info.get("duration")
        duration = min(end - start, max(0, source_duration - start)) if source_duration else end - start
        self.output_probe = validate_output(output_path, self.encoding_policy, duration, self.ffprobe)
        if self.quality_policy:
            self.quality_policy.check(self.encoding_policy.width, self.encoding_policy.height, self.encoding_policy.fps)

    def diagnostics(self) -> str:
        return self.logger.recent_text()

    def close(self) -> None:
        self.ydl.close()


def cleanup_partial_outputs(output_template: str) -> None:
    # Only an attempt-owned temporary directory may be cleaned. Never glob final
    # positional filenames: they may be completed media from an earlier run.
    path = Path(output_template)
    if not path.parent.name.startswith('.clip-'):
        return
    for candidate in path.parent.iterdir():
        if candidate.is_file():
            candidate.unlink(missing_ok=True)


def check_stop_flag(stop_flag_path: Optional[str]) -> bool:
    return bool(stop_flag_path and Path(stop_flag_path).exists())


def stop_requested(stop_event=None, stop_flag_path: Optional[str] = None) -> bool:
    return bool((stop_event and stop_event.is_set()) or check_stop_flag(stop_flag_path))


def interruptible_sleep(
    duration: float,
    stop_event=None,
    stop_flag_path: Optional[str] = None,
    sleep_func: Callable[[float], None] = time.sleep,
) -> bool:
    remaining = max(0.0, duration)
    while remaining > 0:
        if stop_requested(stop_event, stop_flag_path):
            return False
        interval = min(0.25, remaining)
        sleep_func(interval)
        remaining -= interval
    return not stop_requested(stop_event, stop_flag_path)


def retry_delay(category: str, attempt: int) -> float:
    if category == ERROR_RATE_LIMIT:
        base = 15.0
    elif category == ERROR_FORBIDDEN:
        base = 3.0
    else:
        base = 2.0
    return base * (2 ** max(0, attempt - 1)) + random.uniform(0.0, 1.0)


def download_clip(
    url, start_time, duration, output_template, ffmpeg_executable, cache_directory,
    js_runtime, request_sleep, session_cache, log_callback=print, stop_event=None,
    stop_flag_path=None, session_factory=VideoDownloadSession, sleep_func=time.sleep,
    *, profiles=DOWNLOAD_PROFILES, quality_policy=None, quality_state=None,
    replace_existing=False, deadline_seconds=180,
) -> ClipOutcome:
    policy = quality_policy or QualityPolicy(maximum_edge=profiles[0].max_height or 1080,
        minimum_edge=min(1080, profiles[0].max_height or 1080))
    state = quality_state or VideoQualityState()
    start, end = int(start_time), int(start_time + duration)
    identity = {'source': hashlib.sha256(source_identity(url).encode()).hexdigest(),
                'start': start, 'end': end, 'policy': policy.fingerprint, 'encodingVersion': 1}
    def cache_key(profile):
        return identity['source'] + ':' + policy.fingerprint + ':' + profile.name
    transaction = OutputTransaction(Path(output_template.replace('%(ext)s', 'mp4')), identity, replace_existing)
    attempts, discovery_errors, discovery = [], [], []
    def result(status, message='', record=None):
        return ClipOutcome(status, message, len(attempts), {
            'policy': policy.payload(), 'target': state.target, 'sourceKey': identity['source'],
            'attempts': attempts, 'discoveryErrors': discovery_errors, 'discovery': discovery,
            'discoveryComplete': not discovery_errors,
            'outputPresentButNotDelivered': status != 'OK' and transaction.destination.exists(), **(record or {})})
    try:
        with OperationControl(lambda: stop_requested(stop_event, stop_flag_path), deadline_seconds) as control:
            existing = transaction.existing()
            if existing:
                encoding = EncodingPolicy(**existing['encoding'])
                state.accept(policy, encoding)
                validate_output(transaction.destination, encoding, existing['duration'], check_encoding_tools(ffmpeg_executable))
                return result('OK', record={**existing, 'reused': True})
            ranked = []
            # A profile that failed discovery for this video is skipped for 5 minutes,
            # unless every profile failed; then all are retried.
            now = time.monotonic()
            usable = [p for p in profiles if state.failed_profiles.get(p.name, 0) <= now] or list(profiles)
            for profile in usable:
                control.check()
                session = session_cache.get(cache_key(profile))
                try:
                    if session is None:
                        session = session_factory(url, profile, ffmpeg_executable, cache_directory,
                                                  request_sleep, js_runtime, log_callback)
                        session_cache[cache_key(profile)] = session
                    inventory = session.discover(policy) if session.inventory_info is None or time.monotonic() - getattr(session, 'extracted_at', time.monotonic()) > 300 else candidates(
                        session.inventory_info.get('formats', [session.inventory_info]), policy,
                        require_audio='youtube.com/' in source_identity(url))
                    discovered = session.inventory_info.get('formats', [session.inventory_info])
                    tiers = sorted({min(numeric(f.get('width')), numeric(f.get('height'))) for f in discovered
                                    if f.get('vcodec') != 'none' and f.get('width') and f.get('height')}, reverse=True)
                    discovery.append({'profile': profile.name, 'availableQualities': tiers, 'eligibleCandidates': len(inventory)})
                    for candidate in inventory:
                        rank = (min(numeric(candidate.get('width')), numeric(candidate.get('height'))), numeric(candidate.get('fps')))
                        ranked.append((rank, profile, candidate))
                except Exception as error:
                    control.check()
                    category = ERROR_QUALITY if isinstance(error, QualityUnavailable) else classify_error(str(error))
                    discovery_errors.append({'profile': profile.name, 'category': category, 'message': sanitize_diagnostic(error)})
                    if session:
                        session.close()
                    session_cache.pop(cache_key(profile), None)
                    if category == ERROR_RATE_LIMIT:
                        return result(category, sanitize_diagnostic(error))
                    state.failed_profiles[profile.name] = time.monotonic() + 300
            control.check()
            ranked.sort(key=lambda item: item[0], reverse=True)
            if not ranked:
                for cached in session_cache.values():
                    cached.inventory_info = None
                access = next((e for e in discovery_errors if e['category'] != ERROR_QUALITY), None)
                return result(access['category'] if access else ERROR_QUALITY,
                              access['message'] if access else 'No accessible source meets the requested minimum/maximum quality')
            # A provisional target prevents failed high-quality delivery from making
            # a lower advertised candidate an ordinary success. Real probes verify it.
            target = state.target or ranked[0][0]
            if target[0] and state.target is None:
                state.target = target
            queue = list(ranked)
            refreshed = set()
            last_category, last_message = ERROR_QUALITY, 'Locked quality is unavailable'
            with transaction:
                while queue and len(attempts) < MAX_CLIP_ATTEMPTS:
                    control.check()
                    rank, profile, candidate = queue.pop(0)
                    if rank[0] and (rank[0] < target[0] or (rank[1] and rank[1] + 0.1 < target[1])):
                        continue
                    session = session_cache.get(cache_key(profile))
                    if session is None:
                        continue
                    if attempts and last_category != ERROR_QUALITY:  # a quality rejection won't change by waiting
                        delay =min(retry_delay(last_category, len(attempts)), max(0, control.deadline - time.monotonic()))
                        if not interruptible_sleep(delay, stop_event, stop_flag_path, sleep_func):
                            raise DownloadCanceled('Canceled by user')
                    control.check()
                    attempt = {'profile': profile.name, 'formatId': candidate['format_id']}
                    attempts.append(attempt)
                    try:
                        encoding = session.select(candidate, start)
                        policy.check(encoding.width, encoding.height, encoding.fps, target)
                        state.accept(policy, encoding)
                        target = state.target
                        attempt.update(sourceDimensions=[encoding.width, encoding.height], fps=encoding.fps)
                        log_callback(f'      Selected source: {encoding.width}x{encoding.height}, {encoding.fps:g} fps ({profile.name}); strict target {target[0]:g}p\n')
                        session.download(start, end, transaction.template)
                        control.check()
                        policy.check(encoding.width, encoding.height, encoding.fps, target)
                        source_duration = session.info.get('duration')
                        effective_duration = min(end-start, max(0, source_duration-start)) if source_duration else end-start
                        record = {**session.source_record(), 'duration': effective_duration,
                                  'policy': policy.payload(), 'target': target, 'build': build_information(),
                                  'outputDimensions': [encoding.width, encoding.height], 'reused': False}
                        committed = transaction.publish(record)
                        return result('OK', record=committed)
                    except Exception as error:
                        control.check()
                        last_category = (ERROR_QUALITY if isinstance(error, QualityUnavailable) else
                                         ERROR_VALIDATION if isinstance(error, EncodingError) else classify_error(str(error)))
                        last_message = sanitize_diagnostic(error)
                        attempt.update(category=last_category, message=last_message)
                        log_callback(f'      FAILED [{last_category}]: {last_message}\n')
                        cleanup_partial_outputs(transaction.template)
                        if last_category == ERROR_RATE_LIMIT or isinstance(error, EncodingError):
                            break
                        if last_category == ERROR_FORBIDDEN and profile.name not in refreshed and len(attempts) < MAX_CLIP_ATTEMPTS:
                            refreshed.add(profile.name)
                            try:
                                fresh = session.discover(policy)
                                same = [f for f in fresh if min(numeric(f.get('width')), numeric(f.get('height'))) >= target[0]
                                        and numeric(f.get('fps')) + 0.1 >= target[1]]
                                if same:
                                    queue.insert(0, (target, profile, same[0]))
                            except Exception as refresh_error:
                                control.check()
                                attempt['refreshError'] = sanitize_diagnostic(refresh_error)
                return result(last_category, last_message)
    except DownloadCanceled as error:
        return result('CANCELED', str(error))
    except OutputConflict as error:
        return result(ERROR_CONFLICT, str(error))
    except QualityUnavailable as error:
        return result(ERROR_QUALITY, str(error))
    except EncodingError as error:
        return result(ERROR_VALIDATION, sanitize_diagnostic(error))
    except Exception as error:
        return result(classify_error(str(error)), sanitize_diagnostic(error))


def close_sessions(session_cache: Dict[str, VideoDownloadSession]) -> None:
    for session in session_cache.values():
        try:
            session.close()
        except Exception:
            pass
    session_cache.clear()


def log_error_summaries(summary: ProcessingSummary, log_callback: Callable[[str], None]) -> None:
    for category, header in ERROR_HEADERS.items():
        urls = summary.errors.get(category)
        if not urls:
            continue
        log_callback(f"📊 ERROR_SUMMARY: {header}\n")
        for url, timestamps in urls.items():
            values = ";".join(str(int(timestamp)) for timestamp in timestamps)
            log_callback(f"  {url}|{values}\n")
    log_callback(
        "📊 DOWNLOAD_SUMMARY: "
        + json.dumps(summary.payload(), ensure_ascii=False, separators=(",", ":"))
        + "\n"
    )


def _process_clips(
    csv_path: str,
    output_base_dir: str,
    ffmpeg_executable: Path,
    js_runtime: Optional[Dict[str, object]],
    clip_sleep_min: float = 1.0,
    clip_sleep_max: float = 2.0,
    row_sleep_min: float = 10.0,
    row_sleep_max: float = 15.0,
    log_callback: Callable[[str], None] = print,
    stop_event=None,
    stop_flag_path: Optional[str] = None,
    download_clip_func=download_clip,
    sleep_func: Callable[[float], None] = time.sleep,
    *,
    max_height: Optional[int] = None,
    quality_policy=None, replace_existing=False, run_id=None, record_stream=None, retry_targets=None, session_pools=None, session_factory=VideoDownloadSession,
) -> ProcessingSummary:
    policy = quality_policy or QualityPolicy(minimum_edge=min(1080, max_height or 1080), maximum_edge=max_height if max_height is not None else 1080)
    profiles = DOWNLOAD_PROFILES
    callback_profiles = profiles_for_resolution(max_height)
    quality_states = {}
    for key, target in (retry_targets or {}).items():
        if not isinstance(target, list) or len(target) != 2 or not all(numeric(v) for v in target):
            raise ValueError('Invalid retry quality target')
        policy.check(target[0], target[0], target[1])
        quality_states[key] = VideoQualityState(target=tuple(target))
    rows = parse_input_csv(csv_path)
    non_empty_rows = [(index, pairs) for index, pairs in enumerate(rows) if pairs]
    total_clips = sum(len(timestamps) for _, pairs in non_empty_rows for _, timestamps in pairs)
    summary = ProcessingSummary(total=total_clips)
    cache_directory = app_data_directory() / "yt-dlp-cache"
    cache_directory.mkdir(parents=True, exist_ok=True)

    log_callback(f"Processing {len(non_empty_rows)} non-empty rows / {total_clips} clips\n")
    log_callback(
        f"⏱️ Clip Sleep: {clip_sleep_min}-{clip_sleep_max}s | "
        f"Row Sleep: {row_sleep_min}-{row_sleep_max}s\n\n"
    )

    clips_done = 0
    for output_row_num, (_, pairs) in enumerate(non_empty_rows, start=1):
        if stop_requested(stop_event, stop_flag_path):
            summary.canceled = True
            break

        log_callback(f"Row {output_row_num}:\n")
        row_started = time.perf_counter()
        row_output = Path(output_base_dir) / str(output_row_num)
        row_output.mkdir(parents=True, exist_ok=True)
        row_used_network = False

        for url_index, (url, timestamps) in enumerate(pairs, start=1):
            log_callback(f"  URL: {url} with {len(timestamps)} timestamp(s)\n")
            source_key = hashlib.sha256(source_identity(url).encode()).hexdigest()
            sessions = session_pools.setdefault(source_key, {}) if session_pools is not None else {}
            if session_pools is not None:
                session_pools.move_to_end(source_key)
                while len(session_pools) > 8:
                    _, expired = session_pools.popitem(last=False)
                    close_sessions(expired)
            try:
                for clip_index, timestamp in enumerate(timestamps, start=1):
                    if stop_requested(stop_event, stop_flag_path):
                        summary.canceled = True
                        break

                    clips_done += 1
                    output_template = str(
                        row_output
                        / f"{output_row_num}.{url_index}.{clip_index}.%(ext)s"
                    )
                    log_callback(f"    [{clips_done}/{total_clips}] {int(timestamp)}s\n")

                    outcome = download_clip_func(
                        url,
                        timestamp,
                        CLIP_DURATION,
                        output_template,
                        ffmpeg_executable,
                        cache_directory,
                        js_runtime,
                        random.uniform(1.5, 3.0),
                        sessions,
                        log_callback=log_callback,
                        stop_event=stop_event,
                        stop_flag_path=stop_flag_path,
                        sleep_func=sleep_func,
                        **({'profiles': profiles, 'quality_policy': policy,
                            'quality_state': quality_states.setdefault(hashlib.sha256(source_identity(url).encode()).hexdigest(), VideoQualityState()),
                            'replace_existing': replace_existing, 'session_factory': session_factory} if download_clip_func is download_clip else
                           ({'profiles': callback_profiles} if max_height is not None else {})),
                    )

                    record = {'schemaVersion': PROTOCOL_VERSION, 'runId': run_id,
                              'clipId': f'{run_id}:{output_row_num}:{url_index}:{clip_index}',
                              'row': output_row_num, 'pair': url_index, 'clip': clip_index,
                              'url': source_identity(url) if source_identity(url).startswith('https://www.youtube.com/watch?v=') else sanitize_diagnostic(source_identity(url)),
                              'timestamp': int(timestamp),
                              'start': int(timestamp), 'end': int(timestamp + CLIP_DURATION),
                              'path': output_template.replace('%(ext)s', 'mp4'),
                              **outcome.record, 'status': outcome.status, 'message': outcome.message}
                    line = json.dumps(record, ensure_ascii=False, separators=(',', ':'))
                    if record_stream:
                        record_stream.write(line + '\n')
                        record_stream.flush()
                    log_callback('CLIP_RESULT: ' + line + '\n')
                    if outcome.status == "CANCELED":
                        summary.canceled = True
                        break
                    if outcome.ok:
                        summary.succeeded += 1
                    else:
                        summary.add_failure(outcome.status, url, timestamp)
                    # A verified clip from an earlier run made no request, so it needs no pause.
                    if outcome.ok and outcome.record.get('reused'):
                        continue
                    row_used_network = True

                    if clips_done < total_clips:
                        clip_delay = random.uniform(clip_sleep_min, clip_sleep_max)
                        log_callback(f"         Pausing before next clip for {clip_delay:.2f}s\n")
                        if not interruptible_sleep(
                            clip_delay,
                            stop_event,
                            stop_flag_path,
                            sleep_func=sleep_func,
                        ):
                            summary.canceled = True
                            break
            finally:
                if session_pools is None:
                    close_sessions(sessions)

            if summary.canceled:
                break

        elapsed = time.perf_counter() - row_started
        log_callback(f"Row {output_row_num}: completed in {elapsed:.2f}s\n")
        if summary.canceled:
            break
        if row_used_network and output_row_num < len(non_empty_rows):
            row_delay = random.uniform(row_sleep_min, row_sleep_max)
            log_callback(f"         Pausing before next row for {row_delay:.2f}s\n\n")
            if not interruptible_sleep(
                row_delay,
                stop_event,
                stop_flag_path,
                sleep_func=sleep_func,
            ):
                summary.canceled = True
                break

    if summary.canceled:
        log_callback("⏹️ Processing canceled by user.\n")
    targets = {key: list(state.target) for key, state in quality_states.items() if state.target}
    atomic_json(metadata_directory(output_base_dir) / f'run-{run_id}.quality.json',
                {'schemaVersion': PROTOCOL_VERSION, 'policy': policy.payload(), 'targets': targets,
                 'summary': summary.payload(), 'build': build_information()})
    log_error_summaries(summary, log_callback)
    return summary


@lru_cache(maxsize=1)
def build_information():
    base = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent))
    manifest = base / 'downloader-build.json'
    if manifest.is_file():
        build = json.loads(manifest.read_text(encoding='utf-8'))
    else:
        digest = hashlib.sha256()
        for name in ('5_sec_downloader.py', 'downloader_quality.py', 'downloader_output.py', 'downloader_control.py'):
            digest.update((base / name).read_bytes())
        build = {'sourceDigest': digest.hexdigest(), 'buildType': 'source'}
    return {**build, 'schemaVersion': PROTOCOL_VERSION, 'ytDlp': YT_DLP_VERSION,
            'ejs': ejs_version(), 'policyVersion': PROTOCOL_VERSION}


@lru_cache(maxsize=8)
def tool_versions(ffmpeg):
    ffprobe = check_encoding_tools(ffmpeg)
    return {name: media_command([str(path), '-version'], timeout=10).stdout.splitlines()[0]
            for name, path in (('ffmpeg', ffmpeg), ('ffprobe', ffprobe))}


def capabilities():
    return {**build_information(), 'qualityModes': ['strict'],
            'flags': ['--min-quality', '--max-quality', '--resolution', '--replace-existing', '--retry-policy'],
            'defaultPolicy': QualityPolicy().payload()}


def process_clips(*args, **kwargs):
    output = Path(args[1] if len(args) > 1 else kwargs['output_base_dir'])
    output.mkdir(parents=True, exist_ok=True)
    run_id = uuid.uuid4().hex
    with RunLock(output, run_id):
        pools = OrderedDict()
        try:
            with open(metadata_directory(output) / f'run-{run_id}.jsonl', 'x', encoding='utf-8') as records:
                return _process_clips(*args, **kwargs, run_id=run_id, record_stream=records, session_pools=pools)
        finally:
            for sessions in pools.values():
                close_sessions(sessions)


class DownloaderArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.print_usage(sys.stderr)
        self.exit(EXIT_FATAL, f"ERROR: {message}\n")


def parse_arguments(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = DownloaderArgumentParser(description="Download five-second clips from a CSV.")
    parser.add_argument("csv_path")
    parser.add_argument("output_path")
    for name, default in (
        ("clip_sleep_min", 1.0), ("clip_sleep_max", 2.0),
        ("row_sleep_min", 10.0), ("row_sleep_max", 15.0),
    ):
        parser.add_argument(name, type=float, nargs="?", default=default)
    parser.add_argument("stop_flag_path", nargs="?", default=None)
    parser.add_argument('--resolution', choices=['auto', *(str(h) for h in SUPPORTED_HEIGHTS)])
    parser.add_argument('--max-quality', choices=['auto', *(str(h) for h in SUPPORTED_QUALITIES)])
    parser.add_argument('--min-quality', type=int, choices=SUPPORTED_QUALITIES)
    parser.add_argument('--quality-mode', choices=['strict'], default='strict')
    parser.add_argument('--replace-existing', action='store_true')
    parser.add_argument('--retry-policy')
    args = parser.parse_args(argv)
    if args.resolution is not None and args.max_quality is not None:
        parser.error('Use either --resolution or --max-quality, not both')
    maximum = args.max_quality or args.resolution or '1080'
    args.max_height = None if maximum == 'auto' else int(maximum)
    args.min_quality = args.min_quality if args.min_quality is not None else min(1080, args.max_height or 1080)
    try:
        args.quality_policy = QualityPolicy(args.min_quality, args.max_height)
    except ValueError as error:
        parser.error(str(error))
    return args



def main() -> None:
    if sys.argv[1:] == ['--capabilities-json']:
        print(json.dumps(capabilities(), separators=(',', ':')))
        return
    args = parse_arguments()
    csv_path, output_path = args.csv_path, args.output_path
    clip_sleep_min, clip_sleep_max = args.clip_sleep_min, args.clip_sleep_max
    row_sleep_min, row_sleep_max = args.row_sleep_min, args.row_sleep_max
    stop_flag_path = args.stop_flag_path

    if not Path(csv_path).is_file():
        print(f"ERROR: Input CSV file not found: {csv_path}")
        sys.exit(EXIT_FATAL)
    if not Path(output_path).is_dir():
        print(f"ERROR: Output folder does not exist: {output_path}")
        sys.exit(EXIT_FATAL)
    if min(clip_sleep_min, clip_sleep_max, row_sleep_min, row_sleep_max) < 0:
        print("ERROR: Sleep intervals cannot be negative")
        sys.exit(EXIT_FATAL)
    if clip_sleep_min > clip_sleep_max or row_sleep_min > row_sleep_max:
        print("ERROR: Minimum sleep interval cannot exceed maximum")
        sys.exit(EXIT_FATAL)

    ffmpeg_executable = find_ffmpeg_exe()
    if ffmpeg_executable is None:
        print("ERROR: ffmpeg not found. Install FFmpeg and add it to PATH.")
        sys.exit(EXIT_FATAL)

    os.environ["PATH"] = str(ffmpeg_executable.parent) + os.pathsep + os.environ.get("PATH", "")

    try:
        print("🚀 Starting 5-Sec Download...")
        print(f"   CSV: {csv_path}")
        print(f"   Output: {output_path}")
        print(f"   Quality: minimum {args.min_quality}p / maximum {args.max_height or 'best available'}; strict, shorter dimension")
        print('   Build: ' + json.dumps(build_information()))
        print(f"   yt-dlp: {YT_DLP_VERSION}")
        print(f"   FFmpeg: {ffmpeg_executable}")
        print(f"   FFprobe: {check_encoding_tools(ffmpeg_executable)}")
        print("   Output encoding: H.264 High / 8-bit SDR + AAC; source frame rate retained")
        print(f"   EJS solver: {ejs_version() or 'not bundled (remote fallback enabled)'}")
        print(f"   Clip Sleep: {clip_sleep_min}-{clip_sleep_max}s")
        print(f"   Row Sleep: {row_sleep_min}-{row_sleep_max}s")
        if stop_flag_path:
            print(f"   Stop flag: {stop_flag_path}")

        js_runtime = find_js_runtime(print)
        if js_runtime:
            print(f"   JS runtime: {js_runtime['name']} {js_runtime['version']} ({js_runtime['path']})\n")
        else:
            raise RuntimeError("Supported JavaScript runtime unavailable. Install Node.js 22+ or Deno before downloading; quality is not reduced automatically.")

        if not ejs_version():
            raise RuntimeError('EJS solver not bundled. Rebuild/install the pinned dependencies.')
        retry_targets = {}
        companion = Path(args.retry_policy or (str(csv_path) + '.quality.json'))
        if args.retry_policy and not companion.is_file():
            raise ValueError('Retry policy file not found')
        if companion.is_file():
            saved = json.loads(companion.read_text(encoding='utf-8'))
            if saved.get('schemaVersion') != PROTOCOL_VERSION or saved.get('policy') != args.quality_policy.payload():
                raise ValueError('Retry CSV quality policy differs from this run. Select its original minimum/maximum settings.')
            retry_targets = saved.get('targets', {})
        summary = process_clips(
            csv_path,
            output_path,
            ffmpeg_executable,
            js_runtime,
            clip_sleep_min,
            clip_sleep_max,
            row_sleep_min,
            row_sleep_max,
            log_callback=print,
            stop_flag_path=stop_flag_path,
            max_height=args.max_height, quality_policy=args.quality_policy,
            replace_existing=args.replace_existing, retry_targets=retry_targets,
        )
        exit_code = summary.exit_code()
        if exit_code == EXIT_SUCCESS:
            print(f"\n✅ Processing completed: {summary.succeeded}/{summary.total} clips downloaded.")
        elif exit_code == EXIT_PARTIAL_FAILURE:
            print(
                f"\n⚠️ Processing completed with failures: {summary.succeeded} succeeded, "
                f"{summary.failed} failed."
            )
        else:
            print(
                f"\n⏹️ Processing canceled: {summary.succeeded} succeeded, "
                f"{summary.failed} failed, {summary.total - summary.processed} not processed."
            )
        sys.exit(exit_code)
    except Exception as error:
        print(f"\n❌ FATAL_ERROR: {sanitize_diagnostic(error)}")
        sys.exit(EXIT_FATAL)


if __name__ == "__main__":
    main()
