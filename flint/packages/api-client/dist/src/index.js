import axios from 'axios';
// Get API base URL from environment
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
// Create axios instance
const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});
// Add auth token to requests
apiClient.interceptors.request.use((config) => {
    const token = typeof window !== 'undefined'
        ? window.localStorage.getItem('auth_token')
        : process.env.SUPABASE_SERVICE_KEY;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});
// Rate API
export const rateApi = {
    // Get rate for destination and weight
    async getPrice(destination, weight) {
        const response = await apiClient.get('/rates/price', {
            params: { destination, weight },
        });
        return response.data;
    },
    // Get all active rates
    async getAllRates() {
        const response = await apiClient.get('/rates');
        return response.data;
    },
    // Create new rate (admin only)
    async createRate(rate) {
        const response = await apiClient.post('/rates', rate);
        return response.data;
    },
    // Update rate (admin only)
    async updateRate(id, rate) {
        const response = await apiClient.put(`/rates/${id}`, rate);
        return response.data;
    },
};
// Order API
export const orderApi = {
    // Create new order
    async createOrder(formData) {
        const response = await apiClient.post('/orders', formData);
        return response.data;
    },
    // Get order by ID
    async getOrder(id) {
        const response = await apiClient.get(`/orders/${id}`);
        return response.data;
    },
    // Get orders by customer ID
    async getOrdersByCustomer(customerId) {
        const response = await apiClient.get(`/orders/customer/${customerId}`);
        return response.data;
    },
    // Get all orders (admin only)
    async getAllOrders() {
        const response = await apiClient.get('/orders');
        return response.data;
    },
    // Update order status
    async updateOrderStatus(id, status) {
        const response = await apiClient.put(`/orders/${id}/status`, { status });
        return response.data;
    },
    // Enter India Post tracking number (admin only)
    async enterTrackingNumber(id, trackingNumber) {
        const response = await apiClient.put(`/orders/${id}/tracking`, {
            trackingNumber,
        });
        return response.data;
    },
};
// Agent Pickup API
export const agentPickupApi = {
    // Get today's pickups for agent
    async getTodayPickups(agentId) {
        const response = await apiClient.get(`/agent/pickups/today`, {
            params: { agentId },
        });
        return response.data;
    },
    // Scan QR for pickup
    async scanQr(qrData) {
        const response = await apiClient.post('/agent/pickups/scan', {
            qrData,
        });
        return response.data;
    },
    // Update pickup weight
    async updateWeight(pickupId, weight) {
        const response = await apiClient.post(`/agent/pickups/${pickupId}/weight`, {
            weight,
        });
        return response.data;
    },
    // Upload pickup photo
    async uploadPhoto(pickupId, photoUrl) {
        const response = await apiClient.post(`/agent/pickups/${pickupId}/photo`, {
            photoUrl,
        });
        return response.data;
    },
    // Update pickup status
    async updateStatus(pickupId, status) {
        const response = await apiClient.post(`/agent/pickups/${pickupId}/status`, {
            status,
        });
        return response.data;
    },
};
// Payment API
export const paymentApi = {
    // Create Razorpay order
    async createRazorpayOrder(orderId, amount) {
        const response = await apiClient.post('/payments/razorpay/order', {
            orderId,
            amount,
        });
        return response.data;
    },
    // Verify Razorpay payment
    async verifyPayment(razorpayOrderId, razorpayPaymentId) {
        const response = await apiClient.post('/payments/razorpay/verify', {
            razorpayOrderId,
            razorpayPaymentId,
        });
        return response.data.verified;
    },
    // Record manual payment (admin only)
    async recordManualPayment(orderId, amount, method, reference) {
        const response = await apiClient.post('/payments/manual', {
            orderId,
            amount,
            method,
            reference,
        });
        return response.data;
    },
};
// Notification API
export const notificationApi = {
    // Send SMS notification
    async sendSms(phone, message) {
        const response = await apiClient.post('/notifications/sms', { phone, message });
        return response.data;
    },
    // Send email notification
    async sendEmail(to, subject, body) {
        const response = await apiClient.post('/notifications/email', { to, subject, body });
        return response.data;
    },
    // Send notification for order status change
    async sendOrderNotification(orderId, template) {
        const response = await apiClient.post('/notifications/order', {
            orderId,
            template,
        });
        return response.data;
    },
};
// Document API (admin only)
export const documentApi = {
    // Generate sticker PDF
    async generateSticker(orderId) {
        const response = await apiClient.post(`/documents/sticker/${orderId}`);
        return response.data;
    },
    // Generate CN22 PDF
    async generateCn22(orderId) {
        const response = await apiClient.post(`/documents/cn22/${orderId}`);
        return response.data;
    },
    // Generate GST invoice PDF
    async generateGstInvoice(orderId) {
        const response = await apiClient.post(`/documents/gst/${orderId}`);
        return response.data;
    },
    // Print sticker (returns HTML for printing)
    async printSticker(orderId) {
        const response = await apiClient.post(`/documents/print-sticker/${orderId}`);
        return response.data;
    },
};
// Agent API
export const agentApi = {
    // Get today's pickups (admin)
    async getTodayPickups() {
        const response = await apiClient.get('/admin/pickups/today');
        return response.data;
    },
    // Assign agent to order (admin)
    async assignAgent(orderId, agentId) {
        const response = await apiClient.post('/admin/assign-agent', {
            orderId,
            agentId,
        });
        return response.data;
    },
};
export default apiClient;
