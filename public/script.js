const form = document.getElementById('shortenForm');
        const urlInput = document.getElementById('urlInput');
        const result = document.getElementById('result');
        const shortUrlInput = document.getElementById('shortUrl');
        const originalUrlSpan = document.getElementById('originalUrl');
        const errorDiv = document.getElementById('error');

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const url = urlInput.value.trim();
            
            // Hide previous results and errors
            result.classList.remove('show');
            errorDiv.classList.remove('show');

            try {
                const response = await fetch('/api/shorten', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ url })
                });

                const data = await response.json();

                if (data.success) {
                    shortUrlInput.value = data.shortUrl;
                    originalUrlSpan.textContent = data.originalUrl;
                    result.classList.add('show');
                } else {
                    errorDiv.textContent = data.error || 'Failed to shorten URL';
                    errorDiv.classList.add('show');
                }
            } catch (error) {
                errorDiv.textContent = 'An error occurred. Please try again.';
                errorDiv.classList.add('show');
            }
        });

        function copyUrl() {
            shortUrlInput.select();
            document.execCommand('copy');
            
            const btn = event.target;
            const originalText = btn.textContent;
            btn.textContent = 'Copied!';
            
            setTimeout(() => {
                btn.textContent = originalText;
            }, 2000);
        }