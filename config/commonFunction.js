const successResponse = (res, message = 'Success', data = null, code = 200) => {
  return res.status(code).json({
    status: true,
    message,
    data,
    error: null,
  });
};
const errorResponse = (res, message = 'Error', error = null, code = 500) => {
  return res.status(code).json({
    status: false,
    message,
    data: null,
    error,
  });
};
const DateFormatter = (dateInput) => {
  const date = new Date(dateInput);

  if (isNaN(date)) {
    return 'Invalid Date';
  }
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';

  hours = hours % 12;
  hours = hours ? hours : 12;

  const minutesStr = minutes < 10 ? '0' + minutes : minutes;
  const day = date.getDate();
  const daySuffix = (d) => {
    if (d > 3 && d < 21) return 'th';
    switch (d % 10) {
      case 1:
        return 'st';
      case 2:
        return 'nd';
      case 3:
        return 'rd';
      default:
        return 'th';
    }
  };
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  return `${hours}:${minutesStr} ${ampm} at ${day}${daySuffix(day)} ${month} ${year}`;
};
module.exports = { successResponse, errorResponse, DateFormatter };
