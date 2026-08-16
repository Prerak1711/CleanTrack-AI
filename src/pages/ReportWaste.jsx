import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";

function ReportWaste({ onBack = () => {} }) {
    const { t } = useTranslation();
    const { currentUser } = useAuth();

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
    // GET CURRENT LOCATION
    // =====================================================

    const getCurrentLocation = () => {

        return new Promise((resolve, reject) => {

            if (!navigator.geolocation) {

                reject(
                    new Error(
                        "Geolocation is not supported by this browser."
                    )
                );

                return;
            }

            setLocationLoading(true);
            setLocationError("");

            navigator.geolocation.getCurrentPosition(

                (position) => {

                    const coordinates = {

                        latitude:
                            position.coords.latitude,

                        longitude:
                            position.coords.longitude,

                        accuracy:
                            position.coords.accuracy,

                    };

                    console.log(
                        "GPS LOCATION:",
                        coordinates
                    );

                    setLocation(coordinates);

                    setLocationLoading(false);

                    resolve(coordinates);
                },

                (error) => {

                    console.error(
                        "Location error:",
                        error
                    );

                    setLocationLoading(false);

                    let message =
                        "Unable to get your location.";

                    if (
                        error.code ===
                        error.PERMISSION_DENIED
                    ) {

                        message =
                            "Location permission was denied. Please allow location access.";
                    }

                    if (
                        error.code ===
                        error.POSITION_UNAVAILABLE
                    ) {

                        message =
                            "Your current location is unavailable.";
                    }

                    if (
                        error.code ===
                        error.TIMEOUT
                    ) {

                        message =
                            "Location request timed out. Please try again.";
                    }

                    setLocationError(message);

                    reject(
                        new Error(message)
                    );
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

            const API_URL =
                import.meta.env.VITE_API_URL ||
                "https://cleantrack-ai-backend.onrender.com";

            if (!API_URL) {
                throw new Error(
                    "API configuration error: VITE_API_URL is missing. Please check your environment configuration."
                );
            }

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
            // CATEGORY — scene-type takes priority over YOLO class
            // =================================================

            // Priority 1: Recognized scene types from Gemini/backend
            const REPORT_SCENE_LABELS = {
                overflowing_bin:       "Overflowing Garbage Bin",
                garbage_accumulation:  "Garbage Pile / Accumulation",
                roadside_dumping:      "Roadside Waste Dumping",
                scattered_waste:       "Scattered Street Waste",
                normal_waste:          "Litter & Waste Items",
                illegal_dumping:       "Illegal Waste Dumping",
                garbage_pile:          "Garbage Pile",
                littered_area:         "Littered Area",
            };

            // Scene type from backend (may be on result directly or nested)
            const detectedSceneType =
                aiResult.sceneType ||
                (aiResult.geminiResult && aiResult.geminiResult.scene_type) ||
                "";

            // Overflow also matches any sceneType containing "overflow"
            const isOverflowScene =
                detectedSceneType === "overflowing_bin" ||
                (typeof detectedSceneType === "string" && detectedSceneType.includes("overflow"));

            let category;
            if (isOverflowScene) {
                category = "Overflowing Garbage Bin";
            } else if (REPORT_SCENE_LABELS[detectedSceneType]) {
                category = REPORT_SCENE_LABELS[detectedSceneType];
            } else if (aiResult.category && !aiResult.category.includes("-") && aiResult.category !== "No waste detected") {
                // Priority 2: backend-provided category if it's not a raw YOLO class name (hyphens indicate YOLO class)
                category = aiResult.category;
            } else if (aiResult.detections && aiResult.detections.length > 0) {
                // Priority 3: use the top YOLO class only as absolute last resort
                category = aiResult.detections[0].className || "Mixed Municipal Waste";
            } else {
                category = aiResult.category || "Mixed Municipal Waste";
            }

            // Save YOLO object class list separately for admin/driver reference
            const detectionClasses =
                aiResult.detections && aiResult.detections.length > 0
                    ? [...new Set(aiResult.detections.map((d) => d.className))]
                    : [];


            // =================================================
            // AUTHENTICATION CHECK & USER IDENTITY
            // =================================================
            if (!currentUser) {
                alert("Authentication required. Please log in as a citizen before submitting a waste report.");
                setIsAnalyzing(false);
                return;
            }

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

                    // AI CATEGORY & SCENE
                    category:
                        category,

                    sceneType:
                        aiResult.sceneType || null,

                    sceneConfidence:
                        aiResult.sceneConfidence || null,

                    yoloConfidence:
                        aiResult.yoloConfidence || null,

                    verificationSource:
                        aiResult.verificationSource || "YOLO + Gemini",

                    wasteCategories:
                        aiResult.wasteCategories || [],

                    verified:
                        typeof aiResult.verified === "boolean" ? aiResult.verified : true,

                    // AI SEVERITY
                    severity:
                        aiResult.severity,

                    severityScore:
                        aiResult.severityScore,

                    severityReason:
                        aiResult.severityReason || aiResult.reason,

                    // DESCRIPTION
                    description:
                        description.trim() ||
                        aiResult.severityReason ||
                        "Waste detected by CleanTrack AI.",

                    // REAL FIREBASE USER IDENTITY
                    userId:
                        currentUser?.id || currentUser?.uid || currentUser?.email || "citizen-001",

                    reporterName:
                        currentUser?.displayName || currentUser?.name || currentUser?.email || "Citizen User",

                    reporterEmail:
                        currentUser?.email || null,

                    // VERIFICATION (Citizens CANNOT verify or award points to themselves!)
                    verificationStatus:
                        "pending",

                    status:
                        "reported",

                    cleanPoints:
                        0,

                    pointsAwarded:
                        false,

                    // AI INFORMATION
                    objectCount:
                        aiResult.objectCount,

                    detectionCount:
                        aiResult.objectCount,

                    confidence:
                        aiResult.confidence,

                    detections:
                        aiResult.detections,

                    // Raw YOLO class names — separate from the scene category
                    detectionClasses:
                        detectionClasses,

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
                        {t("reportWaste.reportSuccessTitle")}
                    </h1>

                    <p
                        style={{
                            color:
                                "#64756d",
                            marginBottom:
                                "30px",
                        }}
                    >
                        {t("reportWaste.reportSuccessDesc")}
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
                            {t("reportWaste.reportId")}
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
                                    {t("reportWaste.locationSection")}
                                </strong>

                            </div>


                            <p
                                style={{
                                    margin:
                                        "0 0 8px",
                                    fontSize:
                                        "13px",
                                    color:
                                        "#64756d",
                                    lineHeight:
                                        "1.6",
                                }}
                            >

                                {t("reportWaste.latLong", {
                                    lat: Number(reportLocation.latitude).toFixed(4),
                                    lng: Number(reportLocation.longitude).toFixed(4),
                                })}

                                <br />

                                {t("reportWaste.gpsAccuracy")}: ±
                                {reportLocation.accuracy
                                    ? Math.round(
                                        reportLocation.accuracy
                                    )
                                    : "N/A"}{" "}
                                m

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

                                {t("reportWaste.locationSection")} →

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
                                {t("reportWaste.severityAssessment")}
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
                                    t(`status.${submittedReport.severity?.toLowerCase() || "low"}`)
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
                                {t("common.cleanPoints")}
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
                        {t("common.home")}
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
                        display:
                            "flex",
                        alignItems:
                            "center",
                        justifyContent:
                            "space-between",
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

                    <ThemeToggle variant="compact" />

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
                        {t("reportWaste.tag", "AI WASTE DETECTION")}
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
                        {t("common.reportWaste", "Report Waste")}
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
                        {t("reportWaste.subtitle", "Take a photo or upload an image. CleanTrack AI detects waste types, assesses severity, and automatically transmits coordinates to municipal drivers.")}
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
                                        {t("reportWaste.cameraTab")}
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
                                        {t("reportWaste.subtitle")}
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

                                    {t("reportWaste.startCamera")}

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

                                    {t("reportWaste.takePhoto")}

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

                                {t("reportWaste.retakePhoto")}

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
                                    {t("reportWaste.locationSection")}
                                </strong>

                            </div>


                            {locationLoading && (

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
                                    {t("reportWaste.fetchingGps")}
                                </p>

                            )}


                            {location && (

                                <div>

                                    <p
                                        style={{
                                            margin:
                                                "0 0 10px",
                                            color:
                                                "#64756d",
                                            fontSize:
                                                "13px",
                                            lineHeight:
                                                "1.6",
                                        }}
                                    >

                                        {t("reportWaste.latLong", {
                                            lat: location.latitude.toFixed(6),
                                            lng: location.longitude.toFixed(6),
                                        })}

                                        <br />

                                        {t("reportWaste.gpsAccuracy")}: ±
                                        {
                                            location.accuracy
                                                ? Math.round(
                                                    location.accuracy
                                                )
                                                : "N/A"
                                        }{" "}
                                        m

                                    </p>


                                    <a
                                        href={
                                            getMapUrl()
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
                                            padding:
                                                "9px 13px",
                                            borderRadius:
                                                "10px",
                                            background:
                                                "#edf8f3",
                                            color:
                                                "#167653",
                                            fontWeight:
                                                "700",
                                            fontSize:
                                                "12px",
                                            textDecoration:
                                                "none",
                                        }}
                                    >

                                        <Map
                                            size={15}
                                        />

                                        {t("reportWaste.locationSection")}

                                    </a>

                                </div>

                            )}


                            {locationError && (

                                <p
                                    style={{
                                        margin:
                                            0,
                                        color:
                                            "#dc2626",
                                        fontSize:
                                            "13px",
                                    }}
                                >
                                    {locationError}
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
                                        {t("reportWaste.analyzingImage")}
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
                                        {t("reportWaste.analyzingSub")}
                                    </p>

                                </div>

                            )}


                            {aiResult &&
                                !analyzing && (

                                    <div>
                                        {/* ── AUTHORITATIVE VERIFICATION CHECK ──────────────────────
                                            Use every field the backend can return.
                                            "No waste detected" only if ALL are explicitly false/absent.
                                        ─────────────────────────────────────────────────────────── */}
                                        {(() => {
                                            // Derive a single "isVerified" flag from all backend sources
                                            const isVerified =
                                                aiResult.verified === true ||
                                                aiResult.wasteDetected === true ||
                                                aiResult.waste_detected === true ||
                                                aiResult.is_valid_report === true ||
                                                aiResult.verificationStatus === "verified";

                                            // Scene-level label: prefer sceneType mapping, then category, then fallback
                                            const SCENE_LABELS = {
                                                overflowing_bin: "Overflowing Garbage Bin",
                                                garbage_accumulation: "Garbage Pile / Accumulation",
                                                roadside_dumping: "Roadside Waste Dumping",
                                                scattered_waste: "Scattered Street Waste",
                                                normal_waste: "Litter & Waste Items",
                                            };
                                            const sceneLabel =
                                                SCENE_LABELS[aiResult.sceneType] ||
                                                aiResult.category ||
                                                "Waste Detected";

                                            // Overflow-specific headline
                                            const isOverflow =
                                                aiResult.sceneType === "overflowing_bin" ||
                                                (typeof aiResult.sceneType === "string" && aiResult.sceneType.includes("overflow"));

                                            // Confidence: prefer sceneConfidence (Gemini), then yoloConfidence × 100, then confidence × 100
                                            const displayConfidencePct =
                                                typeof aiResult.sceneConfidence === "number"
                                                    ? aiResult.sceneConfidence
                                                    : typeof aiResult.yoloConfidence === "number"
                                                        ? Math.round(aiResult.yoloConfidence * 100)
                                                        : Math.round((aiResult.confidence || 0) * 100);

                                            // Object count
                                            const objCount =
                                                typeof aiResult.objectCount === "number"
                                                    ? aiResult.objectCount
                                                    : (aiResult.detections || []).length;

                                            // Unique detected class names
                                            const uniqueClasses = [
                                                ...new Set((aiResult.detections || []).map((d) => d.className)),
                                            ];

                                            // Verification source label
                                            const verSrc = aiResult.verificationSource || "YOLO + Gemini";

                                            if (isVerified) {
                                                return (
                                                    <>
                                                        {/* ── VERIFIED SUCCESS CARD ───────────── */}
                                                        <div
                                                            style={{
                                                                borderRadius: "14px",
                                                                border: "1.5px solid #bbf7d0",
                                                                background: "linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%)",
                                                                padding: "18px 20px",
                                                                marginBottom: "16px",
                                                            }}
                                                        >
                                                            {/* badge + scene label row */}
                                                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                                                                <div>
                                                                    <span
                                                                        style={{
                                                                            display: "inline-flex",
                                                                            alignItems: "center",
                                                                            gap: "5px",
                                                                            padding: "3px 10px",
                                                                            borderRadius: "20px",
                                                                            background: "#15803d",
                                                                            color: "#ffffff",
                                                                            fontSize: "11.5px",
                                                                            fontWeight: "800",
                                                                            marginBottom: "8px",
                                                                            letterSpacing: "0.04em",
                                                                        }}
                                                                    >
                                                                        ✓ {isOverflow ? t("reportWaste.overflowVerified", "Overflowing Waste Detected") : t("reportWaste.wasteVerified", "Waste Verified")}
                                                                    </span>

                                                                    <h2
                                                                        style={{
                                                                            margin: "0 0 4px",
                                                                            fontSize: "21px",
                                                                            fontWeight: "800",
                                                                            color: "#0f2e1e",
                                                                            lineHeight: "1.2",
                                                                        }}
                                                                    >
                                                                        {sceneLabel}
                                                                    </h2>
                                                                </div>

                                                                {/* Severity pill */}
                                                                <div
                                                                    style={{
                                                                        flexShrink: 0,
                                                                        padding: "7px 14px",
                                                                        borderRadius: "999px",
                                                                        fontSize: "12px",
                                                                        fontWeight: "800",
                                                                        background:
                                                                            aiResult.severity === "High" ? "#fef2f2"
                                                                                : aiResult.severity === "Medium" ? "#fffbeb"
                                                                                    : "#f0fdf4",
                                                                        color:
                                                                            aiResult.severity === "High" ? "#dc2626"
                                                                                : aiResult.severity === "Medium" ? "#d97706"
                                                                                    : "#15803d",
                                                                        border: `1px solid ${
                                                                            aiResult.severity === "High" ? "#fecaca"
                                                                                : aiResult.severity === "Medium" ? "#fde68a"
                                                                                    : "#bbf7d0"
                                                                        }`,
                                                                    }}
                                                                >
                                                                    {t(`status.${(aiResult.severity || "low").toLowerCase()}`, aiResult.severity || "Low").toUpperCase()}
                                                                </div>
                                                            </div>

                                                            {/* Stat grid */}
                                                            <div
                                                                style={{
                                                                    display: "grid",
                                                                    gridTemplateColumns: "repeat(auto-fit, minmax(82px, 1fr))",
                                                                    gap: "8px",
                                                                    marginTop: "14px",
                                                                }}
                                                            >
                                                                {[
                                                                    { label: t("reportWaste.confidenceScore", "AI Confidence"), value: `${displayConfidencePct}%` },
                                                                    { label: t("reportWaste.detectedObjects", "Items Detected"), value: objCount },
                                                                    { label: t("reportWaste.verificationLabel", "Verification"), value: verSrc, small: true },
                                                                ].map(({ label, value, small }) => (
                                                                    <div
                                                                        key={label}
                                                                        style={{
                                                                            background: "#ffffff",
                                                                            border: "1px solid #d1f0dc",
                                                                            borderRadius: "10px",
                                                                            padding: "10px 10px",
                                                                            minWidth: 0,
                                                                            overflow: "hidden",
                                                                        }}
                                                                    >
                                                                        <div style={{ fontSize: "10.5px", color: "#64748b", fontWeight: "600", marginBottom: "3px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                                                            {label}
                                                                        </div>
                                                                        <strong style={{ fontSize: small ? "11.5px" : "18px", color: "#0f2e1e", lineHeight: "1.1", wordBreak: "break-word" }}>
                                                                            {value}
                                                                        </strong>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        {/* AI Reasoning */}
                                                        {(aiResult.severityReason || aiResult.reason) && (
                                                            <div
                                                                style={{
                                                                    padding: "12px 15px",
                                                                    borderRadius: "10px",
                                                                    background: "#f8faf9",
                                                                    border: "1px solid #e2ece6",
                                                                    marginBottom: "14px",
                                                                }}
                                                            >
                                                                <strong style={{ fontSize: "12px", color: "#263d33", display: "block", marginBottom: "4px" }}>
                                                                    {t("reportWaste.aiReasoning", "AI Assessment")}
                                                                </strong>
                                                                <p style={{ margin: 0, color: "#52665e", fontSize: "13px", lineHeight: "1.45" }}>
                                                                    {aiResult.severityReason || aiResult.reason}
                                                                </p>
                                                            </div>
                                                        )}

                                                        {/* Detected object tags */}
                                                        {uniqueClasses.length > 0 && (
                                                            <div style={{ marginBottom: "14px" }}>
                                                                <strong style={{ display: "block", marginBottom: "7px", fontSize: "12px", color: "#475569" }}>
                                                                    {t("reportWaste.detectedObjects", "Detected")} ({objCount} {t("reportWaste.itemsLabel", "items")})
                                                                </strong>
                                                                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                                                    {uniqueClasses.map((item) => (
                                                                        <span
                                                                            key={item}
                                                                            style={{
                                                                                padding: "4px 10px",
                                                                                borderRadius: "16px",
                                                                                background: "#edf8f3",
                                                                                color: "#167653",
                                                                                fontSize: "12px",
                                                                                fontWeight: "600",
                                                                                border: "1px solid #c6ecd9",
                                                                            }}
                                                                        >
                                                                            {t(`categories.${item}`, item)}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </>
                                                );
                                            }

                                            // ── NO WASTE / REJECTED STATE ────────────────────────────
                                            return (
                                                <div
                                                    style={{
                                                        padding: "20px",
                                                        borderRadius: "14px",
                                                        background: "#fffbeb",
                                                        border: "1.5px solid #fde68a",
                                                        marginBottom: "18px",
                                                        textAlign: "center",
                                                    }}
                                                >
                                                    <div style={{ fontSize: "28px", marginBottom: "8px" }}>⚠️</div>
                                                    <h3 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: "800", color: "#92400e" }}>
                                                        {t("reportWaste.noWasteTitle", "No waste detected")}
                                                    </h3>
                                                    <p style={{ margin: "0 0 14px", fontSize: "13.5px", color: "#78350f", lineHeight: "1.5" }}>
                                                        {aiResult.severityReason || aiResult.reason || t("reportWaste.noWasteDesc", "The image does not appear to contain reportable waste.")}
                                                    </p>
                                                    <button
                                                        onClick={retakePhoto}
                                                        type="button"
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: "6px",
                                                            padding: "8px 16px",
                                                            borderRadius: "8px",
                                                            background: "#d97706",
                                                            color: "#ffffff",
                                                            border: "none",
                                                            fontWeight: "700",
                                                            fontSize: "13px",
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        📷 {t("reportWaste.retakePhotoBtn", "Retake Photo")}
                                                    </button>
                                                </div>
                                            );
                                        })()}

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
                                                {t("reportWaste.descriptionLabel")}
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
                                                placeholder={t("reportWaste.descriptionPlaceholder")}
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
                                                ? t("reportWaste.submitting")
                                                : t("reportWaste.submitReport")}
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
                                {t("reportWaste.locationRequired")}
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