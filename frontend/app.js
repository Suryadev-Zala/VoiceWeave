const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const generateBtn = document.getElementById('generateBtn');
const status = document.getElementById('status');
const statusMessage = document.getElementById('statusMessage');
const statusSteps = document.getElementById('statusSteps');

let selectedFile = null;

// Click to upload - Fixed version
uploadArea.addEventListener('click', (e) => {
    e.preventDefault();
    fileInput.click();
});

// Prevent default behavior for drag events
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.add('dragover');
});

uploadArea.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.remove('dragover');
});

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.remove('dragover');

    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFileSelect(files[0]);
    }
});

// File input change - Reset value on click to allow re-uploading same file
fileInput.addEventListener('click', (e) => {
    e.target.value = '';
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileSelect(e.target.files[0]);
    }
});

function handleFileSelect(file) {
    // Validate file type
    if (!file.type.startsWith('audio/')) {
        alert('Please select an audio file');
        return;
    }

    // Validate file size (100MB limit - safe for Gemini free tier)
    const maxSize = 100 * 1024 * 1024; // 100MB
    if (file.size > maxSize) {
        alert(`File size exceeds ${(maxSize / (1024 * 1024)).toFixed(0)}MB limit`);
        return;
    }

    selectedFile = file;
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);
    fileInfo.classList.add('show');
    generateBtn.disabled = false;
}


function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

generateBtn.addEventListener('click', async () => {
    if (!selectedFile) {
        alert('Please select a file first');
        return;
    }

    const deployTo = document.querySelector('input[name="deployTo"]:checked').value;

    generateBtn.disabled = true;
    status.className = 'status show processing';
    statusMessage.innerHTML = '';

    // Reset steps
    document.querySelectorAll('.status-steps li').forEach(li => {
        li.classList.remove('active', 'complete');
    });

    try {
        // Upload file
        const formData = new FormData();
        formData.append('audio', selectedFile);
        formData.append('deployTo', deployTo);

        setStepActive('step-upload');

        const response = await fetch('/api/generate-page', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Upload failed');
        }

        const { pipelineId, statusUrl } = await response.json();

        setStepComplete('step-upload');

        // Poll for status
        await pollStatus(statusUrl);

    } catch (error) {
        console.error('Error:', error);
        status.className = 'status show error';
        statusMessage.innerHTML = `<strong>Error:</strong> ${error.message}`;
        generateBtn.disabled = false;
    }
});

async function pollStatus(statusUrl) {
    const pollInterval = 2000; // 2 seconds
    const maxAttempts = 150; // 5 minutes max
    let attempts = 0;

    const poll = async () => {
        try {
            const response = await fetch(statusUrl);

            if (!response.ok) {
                throw new Error('Failed to fetch status');
            }

            const data = await response.json();

            switch (data.state) {
                case 'TRANSCRIBING':
                    setStepActive('step-transcribe');
                    break;
                case 'TRANSCRIBED':
                    setStepComplete('step-transcribe');
                    break;
                case 'GENERATING_PAGE':
                    setStepActive('step-generate');
                    break;
                case 'PAGE_GENERATED':
                    setStepComplete('step-generate');
                    break;
                case 'DEPLOYING':
                    setStepActive('step-deploy');
                    break;
                case 'COMPLETE':
                    setStepComplete('step-deploy');
                    status.className = 'status show success';
                    statusMessage.innerHTML = `
                        <strong>Success!</strong> Your webpage is ready.<br>
                        <a href="${data.pageUrl}" target="_blank" class="result-link">View Webpage →</a>
                        <p style="margin-top: 10px; font-size: 12px; color: #666;">
                            Processing time: ${(data.duration / 1000).toFixed(1)}s
                        </p>
                    `;
                    generateBtn.disabled = false;

                    // Reset for next upload
                    fileInput.value = '';
                    selectedFile = null;
                    return;
                case 'FAILED':
                    throw new Error(data.error || 'Processing failed');
            }

            attempts++;
            if (attempts < maxAttempts) {
                setTimeout(poll, pollInterval);
            } else {
                throw new Error('Processing timeout - please try again');
            }

        } catch (error) {
            console.error('Polling error:', error);
            status.className = 'status show error';
            statusMessage.innerHTML = `<strong>Error:</strong> ${error.message}`;
            generateBtn.disabled = false;
        }
    };

    poll();
}

function setStepActive(stepId) {
    const step = document.getElementById(stepId);
    if (step) {
        step.classList.add('active');
        step.classList.remove('complete');
    }
}

function setStepComplete(stepId) {
    const step = document.getElementById(stepId);
    if (step) {
        step.classList.remove('active');
        step.classList.add('complete');
    }
}
