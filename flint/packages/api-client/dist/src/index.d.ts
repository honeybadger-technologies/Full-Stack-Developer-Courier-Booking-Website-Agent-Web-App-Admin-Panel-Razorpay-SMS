import type { Rate, Order, OrderStatus, BookingFormData, PriceResult, AgentPickup, AgentPickupStatus } from '@cbp/types';
declare const apiClient: import("axios").AxiosInstance;
export declare const rateApi: {
    getPrice(destination: string, weight: number): Promise<PriceResult>;
    getAllRates(): Promise<Rate[]>;
    createRate(rate: Omit<Rate, "id" | "created_at">): Promise<Rate>;
    updateRate(id: string, rate: Partial<Rate>): Promise<Rate>;
};
export declare const orderApi: {
    createOrder(formData: BookingFormData): Promise<Order>;
    getOrder(id: string): Promise<Order>;
    getOrdersByCustomer(customerId: string): Promise<Order[]>;
    getAllOrders(): Promise<Order[]>;
    updateOrderStatus(id: string, status: OrderStatus): Promise<Order>;
    enterTrackingNumber(id: string, trackingNumber: string): Promise<Order>;
};
export declare const agentPickupApi: {
    getTodayPickups(agentId: string): Promise<AgentPickup[]>;
    scanQr(qrData: string): Promise<{
        orderId: string;
        order: Order;
    }>;
    updateWeight(pickupId: string, weight: number): Promise<AgentPickup>;
    uploadPhoto(pickupId: string, photoUrl: string): Promise<AgentPickup>;
    updateStatus(pickupId: string, status: AgentPickupStatus): Promise<AgentPickup>;
};
export declare const paymentApi: {
    createRazorpayOrder(orderId: string, amount: number): Promise<{
        razorpayOrderId: string;
        amount: number;
        currency: string;
    }>;
    verifyPayment(razorpayOrderId: string, razorpayPaymentId: string): Promise<boolean>;
    recordManualPayment(orderId: string, amount: number, method: "bank_transfer" | "cash", reference: string): Promise<{
        success: boolean;
    }>;
};
export declare const notificationApi: {
    sendSms(phone: string, message: string): Promise<{
        success: boolean;
        msg91Id: string;
    }>;
    sendEmail(to: string, subject: string, body: string): Promise<{
        success: boolean;
    }>;
    sendOrderNotification(orderId: string, template: "order_confirmed" | "pickup_scheduled" | "pickup_completed" | "shipped" | "delivered"): Promise<{
        success: boolean;
    }>;
};
export declare const documentApi: {
    generateSticker(orderId: string): Promise<{
        url: string;
    }>;
    generateCn22(orderId: string): Promise<{
        url: string;
    }>;
    generateGstInvoice(orderId: string): Promise<{
        url: string;
    }>;
    printSticker(orderId: string): Promise<{
        html: string;
    }>;
};
export declare const agentApi: {
    getTodayPickups(): Promise<AgentPickup[]>;
    assignAgent(orderId: string, agentId: string): Promise<AgentPickup>;
};
export default apiClient;
//# sourceMappingURL=index.d.ts.map