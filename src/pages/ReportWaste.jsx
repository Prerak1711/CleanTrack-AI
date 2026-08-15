import { useEffect, useRef, useState } from "react";
import {
    ArrowLeft,
    Camera,
    MapPin,
    RefreshCw,
    CheckCircle,
    AlertTriangle,
    Loader2,
    XCircle,
    Map,
} from "lucide-react";

import { saveReport } from "../utils/reportStorage";

function ReportWaste({ onBack = () => {} }) {

    // =====================================================
    // CAMERA
    // =====================================================

    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);

    const [cameraActive, setCameraActive] = useState(false);
    const [capturedImage, setCapturedImage] = useState(null);

    // =====================================================
    // LOCATION
    // =====================================================

    const [location, setLocation] = useState(null);
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationError, setLocationError] = useState("");

    // =====================================================
    // AI
    // =====================================================

    const [analyzing, setAnalyzing] = useState(false);
    const [aiResult, setAiResult] = useState(null);
    const [aiError, setAiError] = useState("");

    // =====================================================
    // DESCRIPTION
    // =====================================================

    const [description, setDescription] = useState("");

    // =====================================================
    // SUBMIT
    // =====================================================

    const [submitting, setSubmitting] = useState(false);
    const [submittedReport, setSubmittedReport] = useState(null);


    // =====================================================
    // START CAMERA
    // =====================================================

    const startCamera = async () => {

        try {

            setAiError("");
            setLocationError("");

            stopCamera();

            if (
                !navigator.mediaDevices ||
                !navigator.mediaDevices.getUserMedia
            ) {
                throw new Error(
                    "Camera is not supported by this browser."
                );
            }

            const stream =
                await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: {
                            ideal: "environment",
                        },
                        width: {
                            ideal: 1280,
                        },
                        height: {
                            ideal: 720,
                        },
                    },
                    audio: false,
                });

            streamRef.current = stream;

            if (videoRef.current) {

                videoRef.current.srcObject = stream;

                await videoRef.current.play();
            }

            setCameraActive(true);

        } catch (error) {

            console.error(
                "Camera error:",
                error
            );

            setCameraActive(false);

            setAiError(
                "Unable to access the camera. Please allow camera permission and try again."
            );
        }
    };


    // =====================================================
    // STOP CAMERA
    // =====================================================

    const stopCamera = () => {

        if (streamRef.current) {

            streamRef.current
                .getTracks()
                .forEach((track) => {
                    track.stop();
                });

            streamRef.current = null;
        }

        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }

        setCameraActive(false);
    };


    // =====================================================
    // CLEAN CAMERA ON UNMOUNT
    // =====================================================

    useEffect(() => {

        return () => {

            if (streamRef.current) {

                streamRef.current
                    .getTracks()
                    .forEach((track) => {
                        track.stop();
                    });
            }
        };

    }, []);


    // =====================================================
    // RESOLVE WARD FROM BACKEND
    // =====================================================

    const resolveLocationWard = async (latitude, longitude, accuracy) => {
        const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
        try {
            const response = await fetch(`${API_URL}/location/resolve`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    latitude: Number(latitude),
                    longitude: Number(longitude),
                }),
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.detail || `Server returned status ${response.status}`);
            }

            const data = await response.json();

            if (data.success) {
                const resolved = {
                    latitude: Number(latitude),
                    longitude: Number(longitude),
                    accuracy: accuracy || null,
                    city: data.city || "Ahmedabad",
                    ward_code: data.ward_code,
                    ward_name: data.ward_name,
                    ward_lgd_code: data.ward_lgd_code,
                };
                setLocation(resolved);
                setLocationError("");
                return resolved;
            } else {
                const errorMessage = data.error || "Location is outside supported Ahmedabad ward boundaries.";
                setLocation(null);
                setLocationError(errorMessage);
                throw new Error(errorMessage);
            }

        } catch (error) {
            console.error("Location resolution error:", error);
            const msg = error.message || "Unable to resolve location to an Ahmedabad ward.";
            setLocationError(msg);
            throw error;
        }
    };


    // =====================================================
    // GET CURRENT LOCATION
    // =====================================================

    const getCurrentLocation = () => {

        return new Promise((resolve, reject) => {

            if (!navigator.geolocation) {
                const msg = "Geolocation is not supported by this browser.";
                setLocationError(msg);
                reject(new Error(msg));
                return;
            }

            setLocationLoading(true);
            setLocationError("");

            navigator.geolocation.getCurrentPosition(

                async (position) => {

                    const lat = position.coords.latitude;
                    const lon = position.coords.longitude;
                    const acc = position.coords.accuracy;

                    console.log("GPS LOCATION:", { latitude: lat, longitude: lon, accuracy: acc });

                    try {
                        const resolvedLocation = await resolveLocationWard(lat, lon, acc);
                        setLocationLoading(false);
                        resolve(resolvedLocation);
                    } catch (err) {
                        setLocationLoading(false);
                        reject(err);
                    }
                },

                (error) => {

                    console.error("Location error:", error);
                    setLocationLoading(false);

                    let message = "Unable to get your location.";

                    if (error.code === error.PERMISSION_DENIED) {
                        message = "Location permission was denied. Please allow location access.";
                    } else if (error.code === error.POSITION_UNAVAILABLE) {
                        message = "Your current location is unavailable.";
                    } else if (error.code === error.TIMEOUT) {
                        message = "Location request timed out. Please try again.";
                    }

                    setLocationError(message);
                    reject(new Error(message));
                },

                {
                    enableHighAccuracy: true,
                    timeout: 15000,
                    maximumAge: 0,
                }
            );
        });
    };



    // =====================================================
    // CAPTURE PHOTO
    // =====================================================

    const capturePhoto = async () => {

        if (!videoRef.current) {

            setAiError(
                "Camera is not ready."
            );

            return;
        }

        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (!canvas) {

            setAiError(
                "Unable to capture the image."
            );

            return;
        }

        canvas.width =
            video.videoWidth || 1280;

        canvas.height =
            video.videoHeight || 720;

        const context =
            canvas.getContext("2d");

        if (!context) {

            setAiError(
                "Unable to process the camera image."
            );

            return;
        }

        context.drawImage(
            video,
            0,
            0,
            canvas.width,
            canvas.height
        );

        const imageData =
            canvas.toDataURL(
                "image/jpeg",
                0.9
            );

        setCapturedImage(imageData);

        stopCamera();

        setAiResult(null);
        setAiError("");

        // Get GPS immediately after photo
        let currentLocation;

        try {

            currentLocation =
                await getCurrentLocation();

        } catch (error) {

            console.error(error);

            return;
        }

        // Analyze with AI
        await analyzeImage(
            imageData,
            currentLocation
        );
    };


    // =====================================================
    // DATA URL -> FILE
    // =====================================================

    const dataURLToFile = (
        dataURL,
        filename = "camera-capture.jpg"
    ) => {

        const parts =
            dataURL.split(",");

        const header = parts[0];
        const base64 = parts[1];

        const mimeMatch =
            header.match(
                /:(.*?);/
            );

        const mime =
            mimeMatch
                ? mimeMatch[1]
                : "image/jpeg";

        const binary =
            atob(base64);

        const bytes =
            new Uint8Array(
                binary.length
            );

        for (
            let i = 0;
            i < binary.length;
            i++
        ) {

            bytes[i] =
                binary.charCodeAt(i);
        }

        return new File(
            [bytes],
            filename,
            {
                type: mime,
            }
        );
    };


    // =====================================================
    // ANALYZE IMAGE WITH YOLO
    // =====================================================

    const analyzeImage = async (
        imageData,
        currentLocation
    ) => {

        try {

            setAnalyzing(true);
            setAiError("");
            setAiResult(null);

            const imageFile =
                dataURLToFile(
                    imageData,
                    "camera-capture.jpg"
                );

            const formData =
                new FormData();

            formData.append(
                "file",
                imageFile
            );

            console.log(
                "Sending image to YOLO..."
            );

            const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

            const response =
                await fetch(
                    `${API_URL}/detect`,
                    {
                        method: "POST",
                        body: formData,
                    }
                );

            if (!response.ok) {

                throw new Error(
                    `AI server returned ${response.status}`
                );
            }

            const result =
                await response.json();

            console.log(
                "YOLO RESULT:",
                result
            );

            if (!result.success) {

                throw new Error(
                    result.error ||
                    "AI analysis failed."
                );
            }

            setAiResult({

                ...result,

                location:
                    currentLocation,

            });

        } catch (error) {

            console.error(
                "YOLO analysis error:",
                error
            );

            setAiError(
                error.message ||
                "Unable to analyze the image with AI."
            );

        } finally {

            setAnalyzing(false);
        }
    };


    // =====================================================
    // RETAKE PHOTO
    // =====================================================

    const retakePhoto = async () => {

        setCapturedImage(null);

        setAiResult(null);

        setAiError("");

        setLocation(null);

        setLocationError("");

        setDescription("");

        await startCamera();
    };


    // =====================================================
    // MAP URL
    // =====================================================

    const getMapUrl = () => {

        if (!location) {
            return "#";
        }

        return (
            `https://www.google.com/maps?q=` +
            `${location.latitude},${location.longitude}`
        );
    };


    // =====================================================
    // SUBMIT REPORT
    // =====================================================

    const handleSubmit = async () => {

        if (!capturedImage) {

            setAiError(
                "Please take a photo first."
            );

            return;
        }

        if (!location) {

            setLocationError(
                "Location is required before submitting the report."
            );

            return;
        }

        if (!aiResult) {

            setAiError(
                "Please wait for AI analysis to finish."
            );

            return;
        }

        if (analyzing) {
            return;
        }

        try {

            setSubmitting(true);

            // =================================================
            // CATEGORY
            // =================================================

            let category =
                aiResult.category ||
                "Unknown";

            if (
                aiResult.detections &&
                aiResult.detections.length > 0
            ) {

                const uniqueCategories =
                    [
                        ...new Set(
                            aiResult.detections.map(
                                (item) =>
                                    item.className
                            )
                        ),
                    ];

                if (
                    uniqueCategories.length > 0
                ) {

                    category =
                        uniqueCategories.join(
                            ", "
                        );
                }
            }


            // =================================================
            // SAVE REPORT
            // =================================================

            const report =
                saveReport({

                    image:
                        capturedImage,

                    imageName:
                        "camera-capture.jpg",

                    // GPS
                    location: {

                        latitude:
                            location.latitude,

                        longitude:
                            location.longitude,

                        accuracy:
                            location.accuracy,

                    },

                    // AI CATEGORY
                    category:

                        category,

                    // AI SEVERITY
                    severity:
                        aiResult.severity,

                    severityScore:
                        aiResult.severityScore,

                    severityReason:
                        aiResult.severityReason,

                    // DESCRIPTION
                    description:
                        description.trim() ||
                        aiResult.severityReason ||
                        "Waste detected by CleanTrack AI.",

                    // VERIFICATION
                    verificationStatus:
                        aiResult.verificationStatus ||
                        "pending",

                    status:
                        "reported",

                    cleanPoints:
                        10,

                    // AI INFORMATION
                    detectionCount:
                        aiResult.objectCount,

                    confidence:
                        aiResult.confidence,

                    detections:
                        aiResult.detections,

                });

            console.log(
                "SAVED REPORT:",
                report
            );

            setSubmittedReport(report);

        } catch (error) {

            console.error(
                "Report submission error:",
                error
            );

            setAiError(
                error.message ||
                "Unable to save the report."
            );

        } finally {

            setSubmitting(false);
        }
    };


    // =====================================================
    // SUCCESS SCREEN
    // =====================================================

    if (submittedReport) {

        const reportLocation =
            submittedReport.location;

        return (

            <div
                className="report-page"
                style={{
                    minHeight:
                        "100vh",
                    background:
                        "#f7faf8",
                    padding:
                        "40px 20px",
                }}
            >

                <div
                    style={{
                        maxWidth:
                            "720px",
                        margin:
                            "0 auto",
                        background:
                            "#ffffff",
                        borderRadius:
                            "24px",
                        padding:
                            "clamp(20px, 5vw, 48px)",
                        textAlign:
                            "center",
                        boxShadow:
                            "0 20px 60px rgba(0,0,0,0.08)",
                    }}
                >

                    <CheckCircle
                        size={70}
                        color="#15966b"
                        style={{
                            marginBottom:
                                "20px",
                        }}
                    />

                    <h1
                        style={{
                            margin:
                                "0 0 10px",
                            color:
                                "#10251c",
                        }}
                    >
                        Report Submitted
                    </h1>

                    <p
                        style={{
                            color:
                                "#64756d",
                            marginBottom:
                                "30px",
                        }}
                    >
                        Thank you for helping
                        keep the city clean.
                    </p>


                    {/* REPORT ID */}

                    <div
                        style={{
                            background:
                                "#f0faf5",
                            border:
                                "1px solid #d7eee3",
                            borderRadius:
                                "16px",
                            padding:
                                "22px",
                            marginBottom:
                                "15px",
                        }}
                    >

                        <p
                            style={{
                                margin:
                                    "0 0 6px",
                                fontSize:
                                    "12px",
                                fontWeight:
                                    "700",
                                color:
                                    "#64756d",
                                textTransform:
                                    "uppercase",
                                letterSpacing:
                                    "0.08em",
                            }}
                        >
                            Report ID
                        </p>

                        <strong
                            style={{
                                fontSize:
                                    "24px",
                                color:
                                    "#15966b",
                            }}
                        >
                            {
                                submittedReport.id
                            }
                        </strong>

                    </div>


                    {/* LOCATION */}

                    {reportLocation && (

                        <div
                            style={{
                                background:
                                    "#f8faf9",
                                border:
                                    "1px solid #e4ece8",
                                borderRadius:
                                    "16px",
                                padding:
                                    "20px",
                                marginBottom:
                                    "15px",
                                textAlign:
                                    "left",
                            }}
                        >

                            <div
                                style={{
                                    display:
                                        "flex",
                                    alignItems:
                                        "center",
                                    gap:
                                        "8px",
                                    marginBottom:
                                        "10px",
                                }}
                            >

                                <MapPin
                                    size={18}
                                    color="#15966b"
                                />

                                <strong>
                                    Report Location
                                </strong>

                            </div>


                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                                    gap: "10px",
                                    fontSize: "13px",
                                    color: "#10251c",
                                    background: "#ffffff",
                                    padding: "10px 12px",
                                    borderRadius: "10px",
                                    border: "1px solid #e4ece8",
                                    marginBottom: "10px",
                                }}
                            >
                                <div>
                                    <span style={{ color: "#718078", fontSize: "11px", display: "block" }}>City</span>
                                    <strong>{reportLocation.city || "Ahmedabad"}</strong>
                                </div>
                                <div>
                                    <span style={{ color: "#718078", fontSize: "11px", display: "block" }}>Ward</span>
                                    <strong>{reportLocation.ward_name || submittedReport.ward_name || "N/A"}</strong>
                                </div>
                                <div>
                                    <span style={{ color: "#718078", fontSize: "11px", display: "block" }}>Ward No</span>
                                    <strong>{reportLocation.ward_code || submittedReport.ward_code || "N/A"}</strong>
                                </div>
                            </div>

                            <p
                                style={{
                                    margin: "0 0 8px",
                                    fontSize: "13px",
                                    color: "#64756d",
                                    lineHeight: "1.6",
                                }}
                            >
                                Latitude: {Number(reportLocation.latitude).toFixed(6)}
                                <br />
                                Longitude: {Number(reportLocation.longitude).toFixed(6)}
                                <br />
                                GPS Accuracy: ±{reportLocation.accuracy ? Math.round(reportLocation.accuracy) : "N/A"} m
                            </p>



                            <a
                                href={
                                    `https://www.google.com/maps?q=` +
                                    `${reportLocation.latitude},${reportLocation.longitude}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                    display:
                                        "inline-flex",
                                    alignItems:
                                        "center",
                                    gap:
                                        "7px",
                                    color:
                                        "#15966b",
                                    fontWeight:
                                        "700",
                                    fontSize:
                                        "13px",
                                    textDecoration:
                                        "none",
                                }}
                            >

                                <Map
                                    size={16}
                                />

                                View on Map →

                            </a>

                        </div>
                    )}


                    {/* STATS */}

                    <div
                        style={{
                            display:
                                "grid",
                            gridTemplateColumns:
                                "repeat(2, 1fr)",
                            gap:
                                "12px",
                            marginBottom:
                                "25px",
                        }}
                    >

                        <div
                            style={{
                                background:
                                    "#f8faf9",
                                borderRadius:
                                    "14px",
                                padding:
                                    "18px",
                            }}
                        >

                            <div
                                style={{
                                    fontSize:
                                        "12px",
                                    color:
                                        "#718078",
                                }}
                            >
                                AI Severity
                            </div>

                            <strong
                                style={{
                                    color:
                                        submittedReport.severity ===
                                            "High"
                                            ? "#dc2626"
                                            : submittedReport.severity ===
                                                "Medium"
                                                ? "#d97706"
                                                : "#15966b",
                                }}
                            >
                                {
                                    submittedReport.severity
                                }
                            </strong>

                        </div>


                        <div
                            style={{
                                background:
                                    "#f8faf9",
                                borderRadius:
                                    "14px",
                                padding:
                                    "18px",
                            }}
                        >

                            <div
                                style={{
                                    fontSize:
                                        "12px",
                                    color:
                                        "#718078",
                                }}
                            >
                                Clean Points
                            </div>

                            <strong
                                style={{
                                    color:
                                        "#15966b",
                                }}
                            >
                                +
                                {
                                    submittedReport.cleanPoints
                                }
                            </strong>

                        </div>

                    </div>


                    <button
                        onClick={onBack}
                        style={{
                            width:
                                "100%",
                            padding:
                                "14px 20px",
                            border:
                                "none",
                            borderRadius:
                                "12px",
                            background:
                                "#15966b",
                            color:
                                "#ffffff",
                            fontSize:
                                "15px",
                            fontWeight:
                                "700",
                            cursor:
                                "pointer",
                        }}
                    >
                        Back to Home
                    </button>

                </div>

            </div>
        );
    }


    // =====================================================
    // MAIN PAGE
    // =====================================================

    return (

        <div
            className="report-page"
            style={{
                minHeight:
                    "100vh",
                background:
                    "#f7faf8",
            }}
        >

            {/* HEADER */}

            <header
                style={{
                    background:
                        "#ffffff",
                    borderBottom:
                        "1px solid #e5eee9",
                }}
            >

                <div
                    style={{
                        maxWidth:
                            "1180px",
                        margin:
                            "0 auto",
                        padding:
                            "18px 28px",
                    }}
                >

                    <button
                        onClick={onBack}
                        style={{
                            border:
                                "none",
                            background:
                                "transparent",
                            display:
                                "inline-flex",
                            alignItems:
                                "center",
                            gap:
                                "8px",
                            color:
                                "#50645b",
                            fontSize:
                                "14px",
                            fontWeight:
                                "600",
                            cursor:
                                "pointer",
                        }}
                    >

                        <ArrowLeft
                            size={18}
                        />

                        Back

                    </button>

                </div>

            </header>


            {/* MAIN */}

            <main
                style={{
                    maxWidth:
                        "900px",
                    margin:
                        "0 auto",
                    padding:
                        "clamp(20px, 4vw, 50px) 16px 80px",
                }}
            >

                {/* TITLE */}

                <div
                    style={{
                        marginBottom:
                            "32px",
                    }}
                >

                    <p
                        style={{
                            margin:
                                "0 0 10px",
                            color:
                                "#15966b",
                            fontSize:
                                "12px",
                            fontWeight:
                                "800",
                            letterSpacing:
                                "0.14em",
                            textTransform:
                                "uppercase",
                        }}
                    >
                        CleanTrack AI
                    </p>

                    <h1
                        style={{
                            margin:
                                0,
                            fontSize:
                                "clamp(38px, 6vw, 58px)",
                            lineHeight:
                                "1",
                            letterSpacing:
                                "-0.04em",
                            color:
                                "#10251c",
                        }}
                    >
                        Report Waste
                    </h1>

                    <p
                        style={{
                            maxWidth:
                                "650px",
                            margin:
                                "16px 0 0",
                            color:
                                "#64756d",
                            fontSize:
                                "16px",
                            lineHeight:
                                "1.7",
                        }}
                    >
                        Take a photo of the waste.
                        CleanTrack AI will
                        automatically analyze it,
                        determine its severity,
                        and record its location.
                    </p>

                </div>


                {/* CAMERA */}

                {!capturedImage && (

                    <div
                        style={{
                            background:
                                "#ffffff",
                            border:
                                "1px solid #e2ebe6",
                            borderRadius:
                                "22px",
                            overflow:
                                "hidden",
                            boxShadow:
                                "0 10px 35px rgba(22,55,43,0.05)",
                        }}
                    >

                        <div
                            style={{
                                position:
                                    "relative",
                                background:
                                    "#14221c",
                                aspectRatio:
                                    "16 / 10",
                                display:
                                    "flex",
                                alignItems:
                                    "center",
                                justifyContent:
                                    "center",
                            }}
                        >

                            <video
                                ref={
                                    videoRef
                                }
                                autoPlay
                                playsInline
                                muted
                                style={{
                                    width:
                                        "100%",
                                    height:
                                        "100%",
                                    objectFit:
                                        "cover",
                                    display:
                                        cameraActive
                                            ? "block"
                                            : "none",
                                }}
                            />


                            {!cameraActive && (

                                <div
                                    style={{
                                        textAlign:
                                            "center",
                                        color:
                                            "#ffffff",
                                        padding:
                                            "30px",
                                    }}
                                >

                                    <Camera
                                        size={52}
                                        style={{
                                            opacity:
                                                0.8,
                                            marginBottom:
                                                "15px",
                                        }}
                                    />

                                    <h3
                                        style={{
                                            margin:
                                                "0 0 8px",
                                        }}
                                    >
                                        Camera Ready
                                    </h3>

                                    <p
                                        style={{
                                            margin:
                                                0,
                                            color:
                                                "#b8c7c0",
                                            fontSize:
                                                "14px",
                                        }}
                                    >
                                        Take a clear
                                        photo of the
                                        waste.
                                    </p>

                                </div>

                            )}

                        </div>


                        <div
                            style={{
                                padding:
                                    "22px",
                            }}
                        >

                            {!cameraActive ? (

                                <button
                                    onClick={
                                        startCamera
                                    }
                                    style={{
                                        width:
                                            "100%",
                                        padding:
                                            "15px",
                                        border:
                                            "none",
                                        borderRadius:
                                            "12px",
                                        background:
                                            "#15966b",
                                        color:
                                            "#ffffff",
                                        fontSize:
                                            "15px",
                                        fontWeight:
                                            "700",
                                        cursor:
                                            "pointer",
                                        display:
                                            "flex",
                                        alignItems:
                                            "center",
                                        justifyContent:
                                            "center",
                                        gap:
                                            "9px",
                                    }}
                                >

                                    <Camera
                                        size={19}
                                    />

                                    Open Camera

                                </button>

                            ) : (

                                <button
                                    onClick={
                                        capturePhoto
                                    }
                                    style={{
                                        width:
                                            "100%",
                                        padding:
                                            "15px",
                                        border:
                                            "none",
                                        borderRadius:
                                            "12px",
                                        background:
                                            "#15966b",
                                        color:
                                            "#ffffff",
                                        fontSize:
                                            "15px",
                                        fontWeight:
                                            "700",
                                        cursor:
                                            "pointer",
                                        display:
                                            "flex",
                                        alignItems:
                                            "center",
                                        justifyContent:
                                            "center",
                                        gap:
                                            "9px",
                                    }}
                                >

                                    <Camera
                                        size={19}
                                    />

                                    Capture Photo

                                </button>

                            )}

                        </div>

                    </div>

                )}


                {/* HIDDEN CANVAS */}

                <canvas
                    ref={
                        canvasRef
                    }
                    style={{
                        display:
                            "none",
                    }}
                />


                {/* CAPTURED IMAGE */}

                {capturedImage && (

                    <div
                        style={{
                            background:
                                "#ffffff",
                            border:
                                "1px solid #e2ebe6",
                            borderRadius:
                                "22px",
                            overflow:
                                "hidden",
                            boxShadow:
                                "0 10px 35px rgba(22,55,43,0.05)",
                        }}
                    >

                        <div
                            style={{
                                position:
                                    "relative",
                            }}
                        >

                            <img
                                src={
                                    capturedImage
                                }
                                alt="Captured waste"
                                style={{
                                    width:
                                        "100%",
                                    maxHeight:
                                        "500px",
                                    objectFit:
                                        "cover",
                                    display:
                                        "block",
                                }}
                            />


                            <button
                                onClick={
                                    retakePhoto
                                }
                                disabled={
                                    analyzing ||
                                    submitting
                                }
                                style={{
                                    position:
                                        "absolute",
                                    top:
                                        "15px",
                                    right:
                                        "15px",
                                    border:
                                        "none",
                                    borderRadius:
                                        "10px",
                                    padding:
                                        "9px 13px",
                                    background:
                                        "rgba(255,255,255,0.94)",
                                    color:
                                        "#234036",
                                    fontWeight:
                                        "700",
                                    cursor:
                                        "pointer",
                                    display:
                                        "flex",
                                    alignItems:
                                        "center",
                                    gap:
                                        "6px",
                                }}
                            >

                                <RefreshCw
                                    size={16}
                                />

                                Retake

                            </button>

                        </div>


                        {/* =================================================
                            LOCATION
                        ================================================= */}

                        <div
                            style={{
                                padding:
                                    "20px 22px",
                                borderBottom:
                                    "1px solid #edf2ef",
                            }}
                        >

                            <div
                                style={{
                                    display:
                                        "flex",
                                    alignItems:
                                        "center",
                                    gap:
                                        "9px",
                                    marginBottom:
                                        "10px",
                                }}
                            >

                                <MapPin
                                    size={19}
                                    color="#15966b"
                                />

                                <strong>
                                    Report Location
                                </strong>

                            </div>


                            {locationLoading && (
                                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#15966b", fontSize: "14px", padding: "8px 0" }}>
                                    <Loader2 size={18} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} />
                                    <span>Detecting location and resolving ward...</span>
                                </div>
                            )}

                            {!locationLoading && location && (
                                <div>
                                    <div
                                        style={{
                                            background: "#f0faf5",
                                            border: "1px solid #d7eee3",
                                            borderRadius: "14px",
                                            padding: "16px",
                                            marginBottom: "12px",
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "6px",
                                                color: "#15966b",
                                                fontWeight: "800",
                                                fontSize: "14px",
                                                marginBottom: "10px",
                                            }}
                                        >
                                            <MapPin size={17} color="#15966b" />
                                            📍 Location detected
                                        </div>

                                        <div
                                            style={{
                                                display: "grid",
                                                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                                                gap: "10px",
                                                fontSize: "13px",
                                                color: "#10251c",
                                                background: "#ffffff",
                                                padding: "12px",
                                                borderRadius: "10px",
                                                border: "1px solid #e4ece8",
                                            }}
                                        >
                                            <div>
                                                <span style={{ color: "#718078", fontSize: "12px", display: "block" }}>City</span>
                                                <strong>{location.city || "Ahmedabad"}</strong>
                                            </div>

                                            <div>
                                                <span style={{ color: "#718078", fontSize: "12px", display: "block" }}>Ward</span>
                                                <strong>{location.ward_name || "N/A"}</strong>
                                            </div>

                                            <div>
                                                <span style={{ color: "#718078", fontSize: "12px", display: "block" }}>Ward No</span>
                                                <strong>{location.ward_code || "N/A"}</strong>
                                            </div>
                                        </div>
                                    </div>

                                    <p
                                        style={{
                                            margin: "0 0 10px",
                                            color: "#64756d",
                                            fontSize: "13px",
                                            lineHeight: "1.6",
                                        }}
                                    >
                                        Latitude: {location.latitude.toFixed(6)}
                                        <br />
                                        Longitude: {location.longitude.toFixed(6)}
                                        <br />
                                        GPS Accuracy: ±{location.accuracy ? Math.round(location.accuracy) : "N/A"} m
                                    </p>

                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                                        <a
                                            href={getMapUrl()}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "7px",
                                                padding: "9px 13px",
                                                borderRadius: "10px",
                                                background: "#edf8f3",
                                                color: "#167653",
                                                fontWeight: "700",
                                                fontSize: "12px",
                                                textDecoration: "none",
                                            }}
                                        >
                                            <Map size={15} />
                                            View on Map
                                        </a>

                                        <button
                                            type="button"
                                            onClick={getCurrentLocation}
                                            disabled={locationLoading || analyzing || submitting}
                                            style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "7px",
                                                padding: "9px 13px",
                                                borderRadius: "10px",
                                                background: "#f0faf5",
                                                border: "1px solid #c2e5d7",
                                                color: "#15966b",
                                                fontWeight: "700",
                                                fontSize: "12px",
                                                cursor: "pointer",
                                            }}
                                        >
                                            <MapPin size={15} />
                                            📍 Use My Current Location
                                        </button>
                                    </div>
                                </div>
                            )}

                            {!locationLoading && !location && (
                                <button
                                    type="button"
                                    onClick={getCurrentLocation}
                                    disabled={locationLoading || analyzing || submitting}
                                    style={{
                                        width: "100%",
                                        padding: "12px 18px",
                                        borderRadius: "12px",
                                        background: "#f0faf5",
                                        border: "1.5px solid #15966b",
                                        color: "#15966b",
                                        fontWeight: "700",
                                        fontSize: "14px",
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "8px",
                                    }}
                                >
                                    <MapPin size={17} />
                                    📍 Use My Current Location
                                </button>
                            )}

                            {locationError && (
                                <p
                                    style={{
                                        margin: "10px 0 0",
                                        color: "#dc2626",
                                        fontSize: "13px",
                                        background: "#fef2f2",
                                        border: "1px solid #fecaca",
                                        borderRadius: "10px",
                                        padding: "10px 14px",
                                    }}
                                >
                                    ⚠️ {locationError}
                                </p>
                            )}


                        </div>


                        {/* =================================================
                            AI ANALYSIS
                        ================================================= */}

                        <div
                            style={{
                                padding:
                                    "22px",
                            }}
                        >

                            {analyzing && (

                                <div
                                    style={{
                                        padding:
                                            "28px",
                                        borderRadius:
                                            "16px",
                                        background:
                                            "#f0faf5",
                                        textAlign:
                                            "center",
                                    }}
                                >

                                    <Loader2
                                        size={34}
                                        color="#15966b"
                                        style={{
                                            animation:
                                                "spin 1s linear infinite",
                                        }}
                                    />

                                    <h3
                                        style={{
                                            margin:
                                                "14px 0 6px",
                                            color:
                                                "#17352a",
                                        }}
                                    >
                                        Analyzing waste
                                        with AI...
                                    </h3>

                                    <p
                                        style={{
                                            margin:
                                                0,
                                            color:
                                                "#718078",
                                            fontSize:
                                                "14px",
                                        }}
                                    >
                                        YOLO is detecting
                                        waste and
                                        calculating
                                        severity.
                                    </p>

                                </div>

                            )}


                            {aiResult &&
                                !analyzing && (

                                    <div>

                                        {/* AI HEADER */}

                                        <div
                                            style={{
                                                display:
                                                    "flex",
                                                alignItems:
                                                    "center",
                                                justifyContent:
                                                    "space-between",
                                                gap:
                                                    "15px",
                                                marginBottom:
                                                    "20px",
                                            }}
                                        >

                                            <div>

                                                <p
                                                    style={{
                                                        margin:
                                                            "0 0 6px",
                                                        fontSize:
                                                            "12px",
                                                        fontWeight:
                                                            "800",
                                                        color:
                                                            "#15966b",
                                                        textTransform:
                                                            "uppercase",
                                                        letterSpacing:
                                                            "0.08em",
                                                    }}
                                                >
                                                    AI Analysis
                                                </p>

                                                <h2
                                                    style={{
                                                        margin:
                                                            0,
                                                        color:
                                                            "#10251c",
                                                        fontSize:
                                                            "24px",
                                                    }}
                                                >
                                                    {
                                                        aiResult.category
                                                    }
                                                </h2>

                                            </div>


                                            {/* SEVERITY */}

                                            <div
                                                style={{
                                                    padding:
                                                        "10px 15px",
                                                    borderRadius:
                                                        "999px",

                                                    background:
                                                        aiResult.severity ===
                                                            "High"
                                                            ? "#fef2f2"
                                                            : aiResult.severity ===
                                                                "Medium"
                                                                ? "#fffbeb"
                                                                : "#f0fdf4",

                                                    color:
                                                        aiResult.severity ===
                                                            "High"
                                                            ? "#dc2626"
                                                            : aiResult.severity ===
                                                                "Medium"
                                                                ? "#d97706"
                                                                : "#15803d",

                                                    fontSize:
                                                        "13px",
                                                    fontWeight:
                                                        "800",
                                                }}
                                            >
                                                {
                                                    aiResult.severity
                                                }
                                            </div>

                                        </div>


                                        {/* STATS */}

                                        <div
                                            style={{
                                                display:
                                                    "grid",
                                                gridTemplateColumns:
                                                    "repeat(2, 1fr)",
                                                gap:
                                                    "12px",
                                                marginBottom:
                                                    "16px",
                                            }}
                                        >

                                            <div
                                                style={{
                                                    padding:
                                                        "16px",
                                                    border:
                                                        "1px solid #e6eee9",
                                                    borderRadius:
                                                        "14px",
                                                }}
                                            >

                                                <div
                                                    style={{
                                                        fontSize:
                                                            "12px",
                                                        color:
                                                            "#718078",
                                                        marginBottom:
                                                            "5px",
                                                    }}
                                                >
                                                    Objects
                                                    detected
                                                </div>

                                                <strong
                                                    style={{
                                                        fontSize:
                                                            "22px",
                                                        color:
                                                            "#17352a",
                                                    }}
                                                >
                                                    {
                                                        aiResult.objectCount
                                                    }
                                                </strong>

                                            </div>


                                            <div
                                                style={{
                                                    padding:
                                                        "16px",
                                                    border:
                                                        "1px solid #e6eee9",
                                                    borderRadius:
                                                        "14px",
                                                }}
                                            >

                                                <div
                                                    style={{
                                                        fontSize:
                                                            "12px",
                                                        color:
                                                            "#718078",
                                                        marginBottom:
                                                            "5px",
                                                    }}
                                                >
                                                    Confidence
                                                </div>

                                                <strong
                                                    style={{
                                                        fontSize:
                                                            "22px",
                                                        color:
                                                            "#17352a",
                                                    }}
                                                >
                                                    {Math.round(
                                                        (
                                                            aiResult.confidence ||
                                                            0
                                                        ) *
                                                        100
                                                    )}
                                                    %
                                                </strong>

                                            </div>

                                        </div>


                                        {/* SEVERITY REASON */}

                                        <div
                                            style={{
                                                padding:
                                                    "15px",
                                                borderRadius:
                                                    "12px",
                                                background:
                                                    "#f8faf9",
                                                marginBottom:
                                                    "20px",
                                            }}
                                        >

                                            <strong
                                                style={{
                                                    fontSize:
                                                        "13px",
                                                    color:
                                                        "#263d33",
                                                }}
                                            >
                                                Why this
                                                severity?
                                            </strong>

                                            <p
                                                style={{
                                                    margin:
                                                        "6px 0 0",
                                                    color:
                                                        "#718078",
                                                    fontSize:
                                                        "13px",
                                                    lineHeight:
                                                        "1.5",
                                                }}
                                            >
                                                {
                                                    aiResult.severityReason
                                                }
                                            </p>

                                        </div>


                                        {/* DETECTED WASTE */}

                                        {aiResult.detections &&
                                            aiResult
                                                .detections
                                                .length >
                                            0 && (

                                                <div
                                                    style={{
                                                        marginBottom:
                                                            "20px",
                                                    }}
                                                >

                                                    <strong
                                                        style={{
                                                            display:
                                                                "block",
                                                            marginBottom:
                                                                "10px",
                                                            fontSize:
                                                                "13px",
                                                        }}
                                                    >
                                                        Detected
                                                        waste
                                                    </strong>

                                                    <div
                                                        style={{
                                                            display:
                                                                "flex",
                                                            flexWrap:
                                                                "wrap",
                                                            gap:
                                                                "7px",
                                                        }}
                                                    >

                                                        {[
                                                            ...new Set(
                                                                aiResult.detections.map(
                                                                    (
                                                                        item
                                                                    ) =>
                                                                        item.className
                                                                )
                                                            ),
                                                        ].map(
                                                            (
                                                                item
                                                            ) => (

                                                                <span
                                                                    key={
                                                                        item
                                                                    }
                                                                    style={{
                                                                        padding:
                                                                            "6px 10px",
                                                                        borderRadius:
                                                                            "999px",
                                                                        background:
                                                                            "#edf8f3",
                                                                        color:
                                                                            "#167653",
                                                                        fontSize:
                                                                            "12px",
                                                                        fontWeight:
                                                                            "700",
                                                                    }}
                                                                >
                                                                    {
                                                                        item
                                                                    }
                                                                </span>

                                                            )
                                                        )}

                                                    </div>

                                                </div>

                                            )}


                                        {/* DESCRIPTION */}

                                        <div>

                                            <label
                                                style={{
                                                    display:
                                                        "block",
                                                    marginBottom:
                                                        "8px",
                                                    fontSize:
                                                        "13px",
                                                    fontWeight:
                                                        "700",
                                                    color:
                                                        "#263d33",
                                                }}
                                            >
                                                Additional
                                                description

                                                <span
                                                    style={{
                                                        fontWeight:
                                                            "400",
                                                        color:
                                                            "#8a9891",
                                                    }}
                                                >
                                                    {" "}
                                                    (optional)
                                                </span>

                                            </label>

                                            <textarea
                                                value={
                                                    description
                                                }
                                                onChange={(
                                                    event
                                                ) =>
                                                    setDescription(
                                                        event
                                                            .target
                                                            .value
                                                    )
                                                }
                                                placeholder="Add any additional information about the waste location..."
                                                rows={4}
                                                style={{
                                                    width:
                                                        "100%",
                                                    boxSizing:
                                                        "border-box",
                                                    resize:
                                                        "vertical",
                                                    padding:
                                                        "13px 14px",
                                                    border:
                                                        "1px solid #dce7e1",
                                                    borderRadius:
                                                        "11px",
                                                    outline:
                                                        "none",
                                                    fontFamily:
                                                        "inherit",
                                                    fontSize:
                                                        "14px",
                                                }}
                                            />

                                        </div>


                                        {/* SUBMIT */}

                                        <button
                                            onClick={
                                                handleSubmit
                                            }
                                            disabled={
                                                submitting ||
                                                analyzing ||
                                                !location
                                            }
                                            style={{
                                                width:
                                                    "100%",
                                                marginTop:
                                                    "18px",
                                                padding:
                                                    "15px",
                                                border:
                                                    "none",
                                                borderRadius:
                                                    "12px",

                                                background:
                                                    submitting ||
                                                        !location
                                                        ? "#9bcdb9"
                                                        : "#15966b",

                                                color:
                                                    "#ffffff",
                                                fontSize:
                                                    "15px",
                                                fontWeight:
                                                    "700",

                                                cursor:
                                                    submitting ||
                                                        !location
                                                        ? "not-allowed"
                                                        : "pointer",
                                            }}
                                        >
                                            {submitting
                                                ? "Submitting Report..."
                                                : "Submit Waste Report"}
                                        </button>

                                    </div>

                                )}

                        </div>

                    </div>

                )}


                {/* AI ERROR */}

                {aiError && (

                    <div
                        style={{
                            marginTop:
                                "18px",
                            padding:
                                "15px 17px",
                            borderRadius:
                                "12px",
                            background:
                                "#fef2f2",
                            border:
                                "1px solid #fecaca",
                            color:
                                "#b91c1c",
                            display:
                                "flex",
                            alignItems:
                                "flex-start",
                            gap:
                                "10px",
                            fontSize:
                                "13px",
                            lineHeight:
                                "1.5",
                        }}
                    >

                        <XCircle
                            size={18}
                            style={{
                                flexShrink:
                                    0,
                            }}
                        />

                        <span>
                            {aiError}
                        </span>

                    </div>

                )}


                {/* LOCATION WARNING */}

                {capturedImage &&
                    !location &&
                    !locationLoading && (

                        <div
                            style={{
                                marginTop:
                                    "18px",
                                padding:
                                    "15px 17px",
                                borderRadius:
                                    "12px",
                                background:
                                    "#fffbeb",
                                border:
                                    "1px solid #fde68a",
                                color:
                                    "#92400e",
                                display:
                                    "flex",
                                alignItems:
                                    "flex-start",
                                gap:
                                    "10px",
                                fontSize:
                                    "13px",
                            }}
                        >

                            <AlertTriangle
                                size={18}
                            />

                            <span>
                                Location is required
                                to submit this
                                report.
                            </span>

                        </div>

                    )}

            </main>


            {/* SPIN ANIMATION */}

            <style>
                {`
                    @keyframes spin {
                        from {
                            transform: rotate(0deg);
                        }

                        to {
                            transform: rotate(360deg);
                        }
                    }
                `}
            </style>

        </div>
    );
}

export default ReportWaste;